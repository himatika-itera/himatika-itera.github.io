/**
 * Surat.gs — Layanan Order Nomor Surat (Rilis 2).
 *
 * Alur: PERM2 (atau PERM1) mengunggah .tex (LaTeX) + mengisi detail -> status PENGAJUAN -> PERM1 menyetujui:
 *   server memberi nomor otomatis (urutan dilanjutkan dari database NOMOR_SURAT), mengganti penanda {{NOMOR SURAT}} di berkas .tex,
 *   menyimpan salinan hasil di Drive (folder PRIVAT) dan mencatat nomor ke sheet NOMOR_SURAT.
 *
 * Keamanan: file hanya di folder Drive privat (tidak pernah dibagikan); diunduh lewat Apps Script setelah cek izin;
 * berkas .tex diperiksa (teks UTF-8, tanpa perintah shell/tulis-berkas) dan nilai disisipkan dengan escape LaTeX; nomor dihitung di dalam kunci (tidak bisa ganda).
 */

const SURAT_MAX_BYTES = 1024 * 1024;
const SURAT_MAX_JUMLAH = 150;
const SURAT_BATCH_MAX = 10;          // maks. pengajuan disetujui per panggilan
const SURAT_BATCH_MS = 100 * 1000;   // dan maks. waktu per panggilan (batas Apps Script 6 menit)
const SURAT_MIME = 'application/x-tex';
const SURAT_PLACEHOLDERS = ['kode', 'urut', 'jenis', 'kode_tujuan', 'departemen', 'kabinet', 'tahun', 'bulan'];

// ---------- Berkas LaTeX (.tex) ----------
// Penanda yang diganti: {{NOMOR SURAT}} (huruf besar/kecil & spasi longgar). Penanda pada baris yang dikomentari (%) diabaikan.
const TEX_MARKER_RE = /\{\{\s*NOMOR\s+SURAT\s*\}\}/gi;
const TEX_MAX_CHARS = 20 * 1024 * 1024;

/** Memeriksa teks .tex: bukan biner, UTF-8 sah, tanpa perintah berbahaya (eksekusi shell / tulis berkas). */
function texCheck_(txt) {
  if (txt.indexOf('\u0000') >= 0 || txt.indexOf('\uFFFD') >= 0) throw new ApiError('VALIDATION_ERROR', 'File bukan berkas teks .tex UTF-8 yang valid');
  if (/\\write18|\\openout|\\immediate\s*\\write|\\input\s*\{?\s*\||\\ShellEscape|\\usepackage(\[[^\]]*\])?\{shellesc\}/i.test(txt)) throw new ApiError('VALIDATION_ERROR', 'Berkas memuat perintah LaTeX yang tidak diizinkan (eksekusi shell / tulis berkas)');
}
function texDecode_(bytes) { return Utilities.newBlob(bytes, 'text/plain', 'in.tex').getDataAsString('UTF-8'); }

/** Mengamankan nilai agar aman disisipkan di dalam LaTeX. */
function texEscape_(s) {
  return String(s).replace(/[\\&%$#_{}~^]/g, function (c) {
    return c === '\\' ? '\\textbackslash{}' : c === '~' ? '\\textasciitilde{}' : c === '^' ? '\\textasciicircum{}' : '\\' + c;
  });
}

/** Posisi penanda {{NOMOR SURAT}} yang tidak berada dalam komentar. */
function texMarkers_(src) {
  const out = []; let off = 0;
  src.split('\n').forEach(function (line) {
    const cm = /(^|[^\\])%/.exec(line), cut = cm ? cm.index + cm[1].length : line.length;
    let m; TEX_MARKER_RE.lastIndex = 0;
    while ((m = TEX_MARKER_RE.exec(line))) { if (m.index < cut) out.push({ start: off + m.index, end: off + m.index + m[0].length }); }
    off += line.length + 1;
  });
  return out;
}
function texFill_(src, valueFor) {
  const ms = texMarkers_(src); let res = '', pos = 0;
  ms.forEach(function (m, i) { res += src.slice(pos, m.start) + texEscape_(valueFor(i)); pos = m.end; });
  return res + src.slice(pos);
}
/** Menggandakan isi dokumen (antara \begin{document} dan \end{document}) n kali, dipisah \clearpage. */
function texDuplicateBody_(src, n) {
  const b = /\\begin\{document\}/.exec(src), eIdx = src.lastIndexOf('\\end{document}');
  if (!b || eIdx < 0 || eIdx < b.index) throw new ApiError('VALIDATION_ERROR', 'Berkas tidak memuat \\begin{document} ... \\end{document}');
  const bodyStart = b.index + b[0].length, body = src.slice(bodyStart, eIdx);
  const mk = texMarkers_(src)[0];
  if (mk.start < bodyStart || mk.start > eIdx) throw new ApiError('VALIDATION_ERROR', 'Untuk banyak nomor, tulisan {{NOMOR SURAT}} harus berada di dalam \\begin{document} ... \\end{document}');
  if (body.length * n > TEX_MAX_CHARS) throw new ApiError('VALIDATION_ERROR', 'Dokumen terlalu besar untuk digandakan ' + n + ' kali. Kurangi jumlah nomor.');
  const parts = []; for (let k = 0; k < n; k++) parts.push(body);
  return src.slice(0, bodyStart) + parts.join('\n\\clearpage\n') + src.slice(eIdx);
}

/**
 * Teks .tex -> { text, count, markers }. nomors = array nomor (atau 1 string).
 *  - 1 nomor: semua {{NOMOR SURAT}} diisi nomor itu.
 *  - n > 1: dokumen memuat 1 penanda (isi dokumen digandakan n kali) ATAU tepat n penanda (diisi berurutan).
 * count = 0 bila penanda tidak ditemukan. dryRun = hanya memeriksa.
 */
function texSetNomor_(src, nomors, dryRun) {
  if (typeof nomors === 'string') nomors = [nomors];
  const n = nomors.length, markers = texMarkers_(src).length;
  if (!markers) return { text: src, count: 0, markers: 0 };
  if (n > 1 && markers !== 1 && markers !== n) throw new ApiError('VALIDATION_ERROR', 'Dokumen memuat ' + markers + ' penanda {{NOMOR SURAT}}, padahal jumlah nomor ' + n + '. Gunakan 1 penanda (isi dokumen digandakan otomatis) atau tepat ' + n + ' penanda.');
  if (dryRun) { if (n > 1 && markers === 1) texDuplicateBody_(src, n); return { text: src, count: n > 1 ? n : markers, markers: markers }; }
  let t = src; if (n > 1 && markers === 1) t = texDuplicateBody_(src, n);
  const res = texFill_(t, function (i) { return n === 1 ? nomors[0] : nomors[i]; });
  return { text: res, count: texMarkers_(t).length, markers: markers };
}

// ---------- format & urutan nomor ----------
const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function nomorFormatCheck_(tmpl) {
  const found = tmpl.match(/\{[^}]*\}/g) || [];
  if (found.indexOf('{urut}') < 0) throw new ApiError('VALIDATION_ERROR', 'Format nomor harus memuat {urut}');
  found.forEach(function (f) { if (SURAT_PLACEHOLDERS.indexOf(f.slice(1, -1)) < 0) throw new ApiError('VALIDATION_ERROR', 'Placeholder tidak dikenal: ' + f + '. Yang tersedia: ' + SURAT_PLACEHOLDERS.map(function (x) { return '{' + x + '}'; }).join(' ')); });
  if (tmpl.replace(/\{[^}]*\}/g, '').indexOf('{') >= 0 || tmpl.replace(/\{[^}]*\}/g, '').indexOf('}') >= 0) throw new ApiError('VALIDATION_ERROR', 'Kurung kurawal format nomor tidak seimbang');
}

function nomorFormat_(st, v) {
  nomorFormatCheck_(st.format_nomor);
  if (st.format_nomor.indexOf('{kode}') >= 0 && !v.kode_jenis) throw new ApiError('VALIDATION_ERROR', 'Kode angka untuk jenis surat "' + v.jenis_surat + '" belum diisi di Pengaturan Portal');
  const digits = parseInt(st.urut_digit, 10) || 3;
  const vals = {
    kode: String(v.kode_jenis || ''),
    urut: String(v.urut).length >= digits ? String(v.urut) : ('000000' + v.urut).slice(-digits),
    jenis: v.jenis_surat, kode_tujuan: v.kode_tujuan, departemen: v.departemen, kabinet: String(v.kabinet || '').replace(/[\/\\]/g, '-'),
    tahun: String(v.tahun), bulan: ROMAN_MONTHS[(v.bulan || 1) - 1]
  };
  return st.format_nomor.replace(/\{(\w+)\}/g, function (m, k) { return vals[k]; });
}

function nomorScope_(st, jenis, tahun) {
  return st.urut_scope === 'global' ? 'ALL' : st.urut_scope === 'tahun' ? String(tahun) : jenis + '|' + tahun;
}
function nomorNextUrut_(scope) {
  let max = 0;
  dbAll_('NOMOR_SURAT').forEach(function (r) { if (String(r.scope) === scope) { const n = Number(r.urut) || 0; if (n > max) max = n; } });
  return max + 1;
}

// ---------- validasi pilihan ----------
function suratOptions_(kind) { return portalOptionsAll_().filter(function (o) { return o.kind === kind; }); }
function suratOptionCheck_(kind, value, label, activeOnly) {
  const opts = suratOptions_(kind);
  const hit = opts.filter(function (o) { return o.value === value && (!activeOnly || o.aktif); })[0];
  if (!hit && (opts.length || kind !== 'departemen')) throw new ApiError('VALIDATION_ERROR', label + ' tidak ada di daftar pilihan');
  if (!hit && !/^[A-Za-z0-9\-]{1,12}$/.test(value)) throw new ApiError('VALIDATION_ERROR', 'Kode ' + label.toLowerCase() + ' "' + value + '" tidak valid untuk nomor surat. Atur di Pengaturan Portal.');
}

/** Kode angka jenis surat (mis. SU -> 02) dari opsi. */
function jenisKode_(jenis) {
  const o = suratOptions_('jenis_surat').filter(function (x) { return x.value === jenis; })[0];
  return o ? o.kode : '';
}
/** Departemen dicocokkan tanpa membedakan huruf besar/kecil, lalu dipakai dalam penulisan resmi dari daftar opsi (mis. "kominfo" -> "KOMINFO"). */
function deptCanon_(dept) {
  const o = suratOptions_('departemen').filter(function (x) { return x.value.toLowerCase() === String(dept).toLowerCase(); })[0];
  return o ? o.value : dept;
}

function suratFolder_() {
  const root = DriveApp.getFolderById(prop_('DRIVE_ROOT_FOLDER_ID', true)), it = root.getFoldersByName('Surat (Privat)');
  return it.hasNext() ? it.next() : root.createFolder('Surat (Privat)');            // sengaja TIDAK dibagikan
}

function suratItem_(r, me) {
  const mgr = me.perm === 'PERM1';
  return {
    id: String(r.id), departemen: String(r.departemen), tujuan: String(r.tujuan), kode_tujuan: String(r.kode_tujuan), jenis_surat: String(r.jenis_surat), perihal: String(r.perihal),
    status: String(r.status).toUpperCase(), nomor_surat: String(r.nomor_surat || ''), nama_file: String(r.nama_file || ''), catatan_keputusan: String(r.catatan_keputusan || ''),
    pemohon: mgr || String(r.pemohon).toLowerCase() === me.email ? String(r.pemohon) : '', mine: String(r.pemohon).toLowerCase() === me.email,
    created_at: String(r.created_at || ''), updated_at: String(r.updated_at || ''), ada_hasil: !!r.file_hasil_id,
    jumlah: Number(r.jumlah) || 1, nomor_akhir: String(r.nomor_akhir || '')
  };
}
function suratAccess_(ctx, row) {
  if (!row) throw new ApiError('NOT_FOUND', 'Pengajuan tidak ditemukan');
  if (ctx.user.perm !== 'PERM1' && String(row.pemohon).toLowerCase() !== ctx.user.email) throw new ApiError('NOT_FOUND', 'Pengajuan tidak ditemukan');
}

// ---------- aksi ----------
function portalListSurat_(ctx, p) {
  const d = validateFields_({ status: { t: 'enum', values: ['PENGAJUAN', 'DISETUJUI', 'DITOLAK'], upper: true } }, p, false);
  const me = ctx.user;
  const items = dbAll_('SURAT_ORDER').filter(function (r) { return (me.perm === 'PERM1' || String(r.pemohon).toLowerCase() === me.email) && (!d.status || String(r.status).toUpperCase() === d.status); })
    .sort(function (a, b) { return String(b.created_at) < String(a.created_at) ? -1 : 1; }).slice(0, 300).map(function (r) { return suratItem_(r, me); });
  return { items: items };
}

function portalCreateSurat_(ctx, p) {
  const me = ctx.user, mgr = me.perm === 'PERM1';
  const spec = {
    tujuan: { t: 'str', required: true, max: 200 }, kode_tujuan: { t: 'str', required: true, max: 12 }, jenis_surat: { t: 'str', required: true, max: 12 },
    perihal: { t: 'str', required: true, max: 300 }, jumlah: { t: 'int', min: 1, max: SURAT_MAX_JUMLAH, def: 1 }
  };
  if (mgr) spec.departemen = { t: 'str', required: true, max: 40 };
  const d = validateFields_(spec, p.data, false);
  let dept = mgr ? d.departemen : me.departemen;
  if (!dept) throw new ApiError('FORBIDDEN', 'Departemen Anda belum diatur di sheet PORTAL_USERS. Hubungi Sekretaris.');
  dept = deptCanon_(dept);
  suratOptionCheck_('kode_tujuan', d.kode_tujuan, 'Kode tujuan', true); suratOptionCheck_('jenis_surat', d.jenis_surat, 'Jenis surat', true); suratOptionCheck_('departemen', dept, 'Departemen', false);
  const f = p.file;
  if (!isPlainObj_(f) || typeof f.filename !== 'string' || typeof f.data_base64 !== 'string' || !f.data_base64) throw new ApiError('VALIDATION_ERROR', 'File surat (.tex) wajib diunggah');
  if (!/\.tex$/i.test(f.filename) || f.filename.length > 120) throw new ApiError('VALIDATION_ERROR', 'File harus berformat .tex');
  if (f.data_base64.length > Math.ceil(SURAT_MAX_BYTES * 4 / 3) + 8) throw new ApiError('PAYLOAD_TOO_LARGE', 'Ukuran dokumen maksimum 1 MB');
  if (!/^[A-Za-z0-9+\/]+={0,2}$/.test(f.data_base64)) throw new ApiError('VALIDATION_ERROR', 'Data file tidak valid');
  const bytes = Utilities.base64Decode(f.data_base64);
  if (bytes.length > SURAT_MAX_BYTES) throw new ApiError('PAYLOAD_TOO_LARGE', 'Ukuran dokumen maksimum 1 MB');
  const text = texDecode_(bytes); texCheck_(text);
  const dummy = []; for (let q = 0; q < d.jumlah; q++) dummy.push('000');
  if (!texSetNomor_(text, dummy, true).count) throw new ApiError('VALIDATION_ERROR', 'Berkas tidak memuat penanda {{NOMOR SURAT}}. Tambahkan penanda itu pada tempat nomor surat lalu unggah ulang.');
  const pending = dbAll_('SURAT_ORDER').filter(function (r) { return String(r.status).toUpperCase() === 'PENGAJUAN' && String(r.pemohon).toLowerCase() === me.email; });
  if (pending.length >= 20) throw new ApiError('VALIDATION_ERROR', 'Terlalu banyak pengajuan yang belum diputuskan (maksimum 20)');

  const id = Utilities.getUuid(), now = nowIso_();
  const file = suratFolder_().createFile(Utilities.newBlob(bytes, SURAT_MIME, id + '.tex'));
  try {
    dbInsert_('SURAT_ORDER', { id: id, pemohon: me.email, departemen: dept, tujuan: d.tujuan, kode_tujuan: d.kode_tujuan, jenis_surat: d.jenis_surat, perihal: d.perihal, status: 'PENGAJUAN',
      nomor_surat: '', nama_file: f.filename.replace(/[\\\/]/g, '_'), file_asli_id: file.getId(), file_hasil_id: '', catatan_keputusan: '', diputuskan_oleh: '', created_at: now, updated_at: now, jumlah: d.jumlah, nomor_akhir: '' });
  } catch (e) { try { file.setTrashed(true); } catch (x) { /* abaikan */ } throw e; }
  audit_(ctx, 'surat.create', id, 'SUCCESS', { jenis: d.jenis_surat, size: bytes.length, jumlah: d.jumlah });
  return { id: id };
}

function portalCancelSurat_(ctx, p) {
  const d = validateFields_({ id: { t: 'str', required: true, max: 64 } }, p, false);
  const row = dbFind_('SURAT_ORDER', d.id);
  if (!row || String(row.pemohon).toLowerCase() !== ctx.user.email) throw new ApiError('NOT_FOUND', 'Pengajuan tidak ditemukan');
  if (String(row.status).toUpperCase() !== 'PENGAJUAN') throw new ApiError('CONFLICT', 'Hanya pengajuan yang belum diputuskan yang dapat dibatalkan');
  try { DriveApp.getFileById(String(row.file_asli_id)).setTrashed(true); } catch (e) { console.warn('hapus file surat gagal'); }
  dbDelete_('SURAT_ORDER', d.id);
  audit_(ctx, 'surat.cancel', d.id, 'SUCCESS', {});
  return {};
}

/** Memberi nomor + menulis ke dokumen + mencatat database untuk SATU pengajuan (dipanggil di dalam kunci tulis). Mengembalikan { nomor_surat, nomor_akhir, jumlah }. */
function suratApprove_(ctx, row, opts) {
  opts = opts || {};
  const st = portalSettings_(), today = todayWib_();
  if (st.format_nomor.indexOf('{kabinet}') >= 0 && !st.kabinet) throw new ApiError('VALIDATION_ERROR', 'Nama kabinet belum diisi di Pengaturan Portal');
  const jumlah = Math.max(1, Math.min(SURAT_MAX_JUMLAH, Number(row.jumlah) || 1));
  const tahun = parseInt(today.slice(0, 4), 10), jenis = String(row.jenis_surat), scope = nomorScope_(st, jenis, tahun);
  const used = {}; dbAll_('NOMOR_SURAT').forEach(function (r) { if (String(r.scope) === scope) used[Number(r.urut) || 0] = true; });
  let start = opts.urut;
  if (!start) { start = 1; Object.keys(used).forEach(function (k) { if (Number(k) >= start) start = Number(k) + 1; }); }
  for (let u = start; u < start + jumlah; u++) if (used[u]) throw new ApiError('CONFLICT', 'Nomor urut ' + u + ' sudah dipakai');
  const common = { jenis_surat: jenis, kode_tujuan: String(row.kode_tujuan), departemen: String(row.departemen), kabinet: st.kabinet, tahun: tahun, bulan: parseInt(today.slice(5, 7), 10), kode_jenis: jenisKode_(jenis) };
  const nomors = [], recs = [], now = nowIso_();
  for (let i = 0; i < jumlah; i++) {
    const nomor = nomorFormat_(st, Object.assign({ urut: start + i }, common)); nomors.push(nomor);
    recs.push({ id: scope + ':' + (start + i), scope: scope, urut: start + i, nomor_surat: nomor, jenis_surat: jenis, kode_tujuan: common.kode_tujuan, departemen: common.departemen, kabinet: st.kabinet, tahun: tahun,
      tujuan: String(row.tujuan), perihal: String(row.perihal), tanggal: today, order_id: String(row.id), diberikan_oleh: ctx.email, sumber: 'SISTEM' });
  }
  let src;
  try { src = DriveApp.getFileById(String(row.file_asli_id)).getBlob().getBytes(); } catch (e) { throw new ApiError('NOT_FOUND', 'File dokumen asli tidak ditemukan di Drive'); }
  if (!/\.tex$/i.test(String(row.nama_file))) throw new ApiError('VALIDATION_ERROR', 'Pengajuan lama berformat .docx tidak didukung lagi. Tolak, lalu minta pemohon mengajukan ulang dengan berkas .tex.');
  const srcText = texDecode_(src); texCheck_(srcText);
  const res = texSetNomor_(srcText, nomors);
  if (!res.count) throw new ApiError('VALIDATION_ERROR', 'Penanda {{NOMOR SURAT}} tidak ditemukan pada berkas');
  const fname = nomors[0].replace(/[\/\\:*?"<>|]/g, '-') + (jumlah > 1 ? '_' + jumlah + '-nomor' : '') + '.tex';
  const out = suratFolder_().createFile(Utilities.newBlob(res.text, SURAT_MIME, fname));
  try {
    dbInsertMany_('NOMOR_SURAT', recs);
    dbUpdate_('SURAT_ORDER', String(row.id), { status: 'DISETUJUI', nomor_surat: nomors[0], nomor_akhir: jumlah > 1 ? nomors[jumlah - 1] : '', jumlah: jumlah, file_hasil_id: out.getId(), catatan_keputusan: opts.catatan || '', diputuskan_oleh: ctx.email, updated_at: now });
  } catch (e) { try { out.setTrashed(true); } catch (x) { /* abaikan */ } throw e; }
  audit_(ctx, 'surat.approve', String(row.id), 'SUCCESS', { nomor: nomors[0], jumlah: jumlah });
  return { nomor_surat: nomors[0], nomor_akhir: jumlah > 1 ? nomors[jumlah - 1] : '', jumlah: jumlah };
}

function portalDecideSurat_(ctx, p) {
  const d = validateFields_({ id: { t: 'str', required: true, max: 64 }, keputusan: { t: 'enum', values: ['SETUJU', 'TOLAK'], required: true, upper: true },
    catatan: { t: 'str', max: 500, def: '' }, urut: { t: 'int', min: 1, max: 999999 } }, p, false);
  const row = dbFind_('SURAT_ORDER', d.id);
  if (!row) throw new ApiError('NOT_FOUND', 'Pengajuan tidak ditemukan');
  if (String(row.status).toUpperCase() !== 'PENGAJUAN') throw new ApiError('CONFLICT', 'Pengajuan ini sudah diputuskan');
  if (d.keputusan === 'TOLAK') {
    if (!d.catatan) throw new ApiError('VALIDATION_ERROR', 'Alasan penolakan wajib diisi');
    dbUpdate_('SURAT_ORDER', d.id, { status: 'DITOLAK', catatan_keputusan: d.catatan, diputuskan_oleh: ctx.email, updated_at: nowIso_() });
    audit_(ctx, 'surat.reject', d.id, 'SUCCESS', {});
    return {};
  }
  return suratApprove_(ctx, row, { urut: d.urut, catatan: d.catatan });
}

/** Setujui semua pengajuan yang menunggu, berurutan menurut waktu pengajuan. Diproses per kelompok (klien mengulang sampai sisa = 0). */
function portalApproveAllSurat_(ctx, p) {
  const skip = {};
  if (p.lewati !== undefined) {
    if (!Array.isArray(p.lewati) || p.lewati.length > 500) throw new ApiError('VALIDATION_ERROR', 'Daftar lewati tidak valid');
    p.lewati.forEach(function (x) { if (typeof x !== 'string' || x.length > 64) throw new ApiError('VALIDATION_ERROR', 'Daftar lewati tidak valid'); skip[x] = true; });
  }
  const pending = dbAll_('SURAT_ORDER').filter(function (r) { return String(r.status).toUpperCase() === 'PENGAJUAN' && !skip[String(r.id)]; })
    .sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? -1 : String(a.created_at) > String(b.created_at) ? 1 : 0; });
  const t0 = Date.now(), ok = [], gagal = [];
  let done = 0;
  for (let i = 0; i < pending.length && done < SURAT_BATCH_MAX && (Date.now() - t0) < SURAT_BATCH_MS; i++) {
    const row = pending[i]; done++;
    try { const r = suratApprove_(ctx, row, {}); ok.push({ id: String(row.id), nomor_surat: r.nomor_surat, jumlah: r.jumlah }); }
    catch (e) {
      if (e instanceof ApiError && ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND'].indexOf(e.code) >= 0) gagal.push({ id: String(row.id), perihal: String(row.perihal), pesan: e.message });
      else throw e;
    }
  }
  const sisa = Math.max(0, pending.length - done);
  audit_(ctx, 'surat.approve_all', '', 'SUCCESS', { disetujui: ok.length, gagal: gagal.length, sisa: sisa });
  return { disetujui: ok.length, gagal: gagal, sisa: sisa, nomor: ok.slice(0, 50) };
}

function portalDownloadSurat_(ctx, p) {
  const d = validateFields_({ id: { t: 'str', required: true, max: 64 }, jenis: { t: 'enum', values: ['asli', 'hasil'], def: 'hasil' } }, p, false);
  const row = dbFind_('SURAT_ORDER', d.id); suratAccess_(ctx, row);
  const fid = d.jenis === 'hasil' ? String(row.file_hasil_id || '') : String(row.file_asli_id || '');
  if (!fid) throw new ApiError('NOT_FOUND', 'File belum tersedia');
  let bytes; try { bytes = DriveApp.getFileById(fid).getBlob().getBytes(); } catch (e) { throw new ApiError('NOT_FOUND', 'File tidak ditemukan di Drive'); }
  const jml = Number(row.jumlah) || 1;
  const base = d.jenis === 'hasil' && row.nomor_surat ? String(row.nomor_surat).replace(/[\/\\:*?"<>|]/g, '-') + (jml > 1 ? '_' + jml + '-nomor' : '') : String(row.nama_file).replace(/\.(tex|docx)$/i, '');
  const ext = /\.docx$/i.test(String(row.nama_file)) ? '.docx' : '.tex';
  return { filename: base + ext, mime_type: ext === '.tex' ? SURAT_MIME : 'application/octet-stream', data_base64: Utilities.base64Encode(bytes) };
}

function portalListNomor_(ctx, p) {
  const d = validateFields_({ tahun: { t: 'int', min: 2000, max: 2100 } }, p, false);
  const items = dbAll_('NOMOR_SURAT').filter(function (r) { return !d.tahun || Number(r.tahun) === d.tahun; })
    .sort(function (a, b) { return String(b.tanggal) === String(a.tanggal) ? Number(b.urut) - Number(a.urut) : (String(b.tanggal) < String(a.tanggal) ? -1 : 1); }).slice(0, 500)
    .map(function (r) { return { id: String(r.id), nomor_surat: String(r.nomor_surat), jenis_surat: String(r.jenis_surat), kode_tujuan: String(r.kode_tujuan), departemen: String(r.departemen), tahun: Number(r.tahun), tujuan: String(r.tujuan), perihal: String(r.perihal), tanggal: String(r.tanggal).slice(0, 10), diberikan_oleh: String(r.diberikan_oleh), sumber: String(r.sumber) }; });
  const st = portalSettings_();
  return { items: items, format: st.format_nomor, urut_digit: st.urut_digit, urut_scope: st.urut_scope };
}

/** Mencatat nomor yang sudah terbit di luar sistem (agar urutan berikutnya melanjutkan). */
function portalAddNomor_(ctx, p) {
  const d = validateFields_({
    jenis_surat: { t: 'str', required: true, max: 12 }, kode_tujuan: { t: 'str', required: true, max: 12 }, departemen: { t: 'str', required: true, max: 40 },
    tahun: { t: 'int', required: true, min: 2000, max: 2100 }, urut: { t: 'int', required: true, min: 1, max: 999999 }, tujuan: { t: 'str', max: 200, def: '' }, perihal: { t: 'str', max: 300, def: '' }
  }, p.data, false);
  d.departemen = deptCanon_(d.departemen);
  suratOptionCheck_('kode_tujuan', d.kode_tujuan, 'Kode tujuan', false); suratOptionCheck_('jenis_surat', d.jenis_surat, 'Jenis surat', false); suratOptionCheck_('departemen', d.departemen, 'Departemen', false);
  const st = portalSettings_(), scope = nomorScope_(st, d.jenis_surat, d.tahun), nid = scope + ':' + d.urut;
  if (dbRowOfKey_('NOMOR_SURAT', nid)) throw new ApiError('CONFLICT', 'Nomor urut ' + d.urut + ' sudah ada');
  const nomor = nomorFormat_(st, { urut: d.urut, jenis_surat: d.jenis_surat, kode_tujuan: d.kode_tujuan, departemen: d.departemen, kabinet: st.kabinet, tahun: d.tahun, bulan: parseInt(todayWib_().slice(5, 7), 10), kode_jenis: jenisKode_(d.jenis_surat) });
  dbInsert_('NOMOR_SURAT', { id: nid, scope: scope, urut: d.urut, nomor_surat: nomor, jenis_surat: d.jenis_surat, kode_tujuan: d.kode_tujuan, departemen: d.departemen, kabinet: st.kabinet, tahun: d.tahun,
    tujuan: d.tujuan, perihal: d.perihal, tanggal: todayWib_(), order_id: '', diberikan_oleh: ctx.email, sumber: 'MANUAL' });
  audit_(ctx, 'nomor.add', nid, 'SUCCESS', {});
  return { nomor_surat: nomor };
}
