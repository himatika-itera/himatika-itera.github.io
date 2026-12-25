/**
 * Portal.gs — Portal Anggota HIMATIKA (Rilis 1): login anggota (PERM1/2/3), opsi & pengaturan, AD/ART, Kalender Program Kerja.
 *
 * Keamanan:
 *  - Daftar anggota + level (PERM) ada di sheet PORTAL_USERS (privat). Login memakai Firebase Email/Password yang sama dengan admin,
 *    tetapi token aplikasi berjenis 'portal' (aud) — tidak dapat dipakai di aksi admin, begitu pula sebaliknya.
 *  - Level SELALU dibaca server dari sheet (cache 60 dtk), tidak pernah dari klien.
 *  - Seluruh input divalidasi dengan skema; teks disimpan polos (klien merender dengan textContent).
 */

// ---------- pengguna portal ----------
function portalUserFromRow_(r) {
  const st = String(r.status || '').trim().toUpperCase();
  return {
    uid: String(r.uid || '').trim(), email: String(r.email).trim().toLowerCase(), nama: String(r.nama || '').trim(),
    perm: String(r.perm || '').trim().toUpperCase(), departemen: String(r.departemen || '').trim(),
    status: (st === '' || st === 'ACTIVE' || st === 'AKTIF') ? 'ACTIVE' : 'INACTIVE'
  };
}
function publicPortalUser_(u) { return { email: u.email, nama: u.nama, perm: u.perm, departemen: u.departemen }; }

function getPortalUser_(uid) {
  const ck = 'puser:' + uid, c = cacheGet_(ck);
  if (c) return c;
  const row = dbAll_('PORTAL_USERS').filter(function (r) { return String(r.uid || '').trim() === String(uid); })[0];
  if (!row) return null;
  const u = portalUserFromRow_(row);
  if (PORTAL_PERMS.indexOf(u.perm) < 0) return null;              // level tidak dikenal => tanpa akses
  cachePut_(ck, u, CFG.USER_CACHE_S);
  return u;
}

/** Aksi portalCreateSession: ID Token sudah diverifikasi; cocokkan email ke PORTAL_USERS, bind UID pada login pertama. */
function portalSessionCreate_(ctx) {
  const id = ctx.identity, email = String(id.email || '').toLowerCase();
  const row = dbAll_('PORTAL_USERS').filter(function (r) { return String(r.email).trim().toLowerCase() === email; })[0];
  if (!row) { console.warn('login portal ditolak: email tidak terdaftar'); throw new ApiError('UNAUTHORIZED', 'Akun ini tidak terdaftar sebagai anggota portal'); }
  const u = portalUserFromRow_(row);
  if (PORTAL_PERMS.indexOf(u.perm) < 0) throw new ApiError('FORBIDDEN', 'Level akses (PERM) akun ini belum diatur di sheet PORTAL_USERS');
  if (u.status !== 'ACTIVE') {
    audit_({ uid: id.uid, email: email }, 'portal.login', '', 'DENIED', { reason: 'INACTIVE' });
    throw new ApiError('USER_INACTIVE', 'Akun tidak aktif');
  }
  if (u.uid && u.uid !== id.uid) {
    audit_({ uid: id.uid, email: email }, 'portal.login', '', 'DENIED', { reason: 'UID_MISMATCH' });
    throw new ApiError('UNAUTHORIZED', 'Akun tidak cocok dengan data anggota. Hubungi pengurus.');
  }
  const patch = { last_login: nowIso_() };
  if (!u.uid) patch.uid = id.uid;
  dbUpdate_('PORTAL_USERS', row.email, patch);
  CacheService.getScriptCache().remove('puser:' + id.uid);
  const s = issueSession_(id.uid, 'portal');
  audit_({ uid: id.uid, email: email }, 'portal.login', s.sid, 'SUCCESS', { perm: u.perm });
  return { application_token: s.token, expires_at: s.exp, user: publicPortalUser_(u), periode: portalPeriode_() };
}

function portalProfile_(ctx) { return { user: publicPortalUser_(ctx.user), session_expires_at: ctx.sess.exp, periode: portalPeriode_() }; }
function portalLogout_(ctx) { revokeSession_(ctx.sess.sid); audit_(ctx, 'portal.logout', ctx.sess.sid, 'SUCCESS', {}); return {}; }

// ---------- pengaturan & opsi ----------
function todayWib_() { return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); }

function portalSettings_() {
  const out = Object.assign({}, DEFAULT_PORTAL_SETTINGS);
  dbAll_('PORTAL_SETTINGS').forEach(function (r) { if (Object.prototype.hasOwnProperty.call(out, String(r.key))) out[String(r.key)] = String(r.value === undefined ? '' : r.value); });
  ['format_nomor', 'urut_digit', 'urut_scope'].forEach(function (k) { if (!out[k]) out[k] = DEFAULT_PORTAL_SETTINGS[k]; });
  return out;
}
/** Tahun periode: dari pengaturan bila diisi, jika tidak = tahun berjalan (periode kabinet Januari–Desember). */
function portalPeriode_() {
  const st = portalSettings_(), y = parseInt(st.periode_tahun, 10);
  return { tahun: (y >= 2000 && y <= 2100) ? y : parseInt(todayWib_().slice(0, 4), 10), kabinet: st.kabinet };
}

/** Kode angka jenis surat selalu 2 digit ('1' -> '01'); Sheets bisa membuang angka nol di depan. */
function padKode_(v) { const s = String(v === undefined || v === null ? '' : v).trim(); return /^\d$/.test(s) ? '0' + s : s; }

function portalOptionsAll_() {
  return dbAll_('PORTAL_OPTIONS').filter(function (r) { return PORTAL_OPTION_KINDS.indexOf(String(r.kind)) >= 0; })
    .map(function (r) { return { id: String(r.id), kind: String(r.kind), value: String(r.value), label: String(r.label || r.value), urutan: Number(r.urutan) || 0, aktif: r.aktif === '' ? true : isTrue_(r.aktif), kode: padKode_(r.kode) }; })
    .sort(function (a, b) { return a.kind === b.kind ? (a.urutan - b.urutan || (a.value < b.value ? -1 : 1)) : (a.kind < b.kind ? -1 : 1); });
}

function portalGetOptions_(ctx) {
  const all = portalOptionsAll_(), mgr = ctx.user.perm === 'PERM1', out = {};
  PORTAL_OPTION_KINDS.forEach(function (k) {
    out[k] = all.filter(function (o) { return o.kind === k && (mgr || o.aktif); })
      .map(function (o) { return mgr ? { value: o.value, label: o.label, urutan: o.urutan, aktif: o.aktif, kode: o.kode } : { value: o.value, label: o.label }; });
  });
  return { options: out, settings: mgr ? portalSettings_() : { kabinet: portalSettings_().kabinet }, periode: portalPeriode_() };
}

function portalSaveOption_(ctx, p) {
  const d = validateFields_({
    kind: { t: 'enum', values: PORTAL_OPTION_KINDS, required: true },
    value: { t: 'str', required: true, max: 12, pattern: /^[A-Za-z0-9\-]+$/ },
    label: { t: 'str', required: true, max: 80 },
    urutan: { t: 'int', min: 0, max: 999, def: 0 }, aktif: { t: 'bool', def: true }, kode: { t: 'str', max: 6, pattern: /^[A-Za-z0-9]*$/, def: '' }
  }, p.data, false);
  const id = d.kind + ':' + d.value, row = { id: id, kind: d.kind, value: d.value, label: d.label, urutan: d.urutan, aktif: d.aktif, kode: d.kind === 'jenis_surat' ? padKode_(d.kode) : '' };
  if (dbRowOfKey_('PORTAL_OPTIONS', id)) dbUpdate_('PORTAL_OPTIONS', id, row); else dbInsert_('PORTAL_OPTIONS', row);
  audit_(ctx, 'portal.option.save', id, 'SUCCESS', {});
  return { id: id };
}

function portalDeleteOption_(ctx, p) {
  const d = validateFields_({ kind: { t: 'enum', values: PORTAL_OPTION_KINDS, required: true }, value: { t: 'str', required: true, max: 12, pattern: /^[A-Za-z0-9\-]+$/ } }, p, false);
  dbDelete_('PORTAL_OPTIONS', d.kind + ':' + d.value);
  audit_(ctx, 'portal.option.delete', d.kind + ':' + d.value, 'SUCCESS', {});
  return {};
}

function portalSaveSettings_(ctx, p) {
  const d = validateFields_({
    kabinet: { t: 'str', max: 60 }, periode_tahun: { t: 'str', max: 4, pattern: /^(20\d\d|2100)?$/ },
    format_nomor: { t: 'str', max: 200, pattern: /^[A-Za-z0-9{}\/\-_. ]*$/ }, urut_digit: { t: 'str', max: 1, pattern: /^[1-6]?$/ },
    urut_scope: { t: 'str', max: 12, pattern: /^(jenis_tahun|tahun|global)?$/ }
  }, p.values, true);
  if (d.format_nomor !== undefined && d.format_nomor !== '') nomorFormatCheck_(d.format_nomor);
  Object.keys(d).forEach(function (k) {
    const row = { key: k, value: d[k], updated_at: nowIso_(), updated_by: ctx.email };
    if (dbRowOfKey_('PORTAL_SETTINGS', k)) dbUpdate_('PORTAL_SETTINGS', k, row); else dbInsert_('PORTAL_SETTINGS', row);
  });
  audit_(ctx, 'portal.settings.save', Object.keys(d).join(','), 'SUCCESS', {});
  return { settings: portalSettings_(), periode: portalPeriode_() };
}

// ---------- AD/ART ----------
const ADART_DOCS = ['AD', 'ART'];
const ADART_CHUNK = 40000;
const ADART_MAX_JSON = 160000;

function adartText_(v, max, label, optional) {
  if (v === undefined || v === null || v === '') { if (optional) return ''; throw new ApiError('VALIDATION_ERROR', label + ' wajib diisi'); }
  if (typeof v !== 'string') throw new ApiError('VALIDATION_ERROR', label + ' tidak valid');
  const x = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!x && !optional) throw new ApiError('VALIDATION_ERROR', label + ' wajib diisi');
  if (x.length > max) throw new ApiError('VALIDATION_ERROR', label + ' terlalu panjang');
  return x;
}
function adartArr_(v, max, label) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > max) throw new ApiError('VALIDATION_ERROR', label + ' tidak valid (maksimum ' + max + ' butir)');
  return v;
}

/** Struktur: { pembukaan, bab:[{judul, pasal:[{judul, ayat:[{teks, poin:[string]}]}]}], penutup }. Nomor bab/pasal/ayat dihitung otomatis oleh klien. */
function validateAdArt_(isi) {
  if (!isPlainObj_(isi)) throw new ApiError('VALIDATION_ERROR', 'Isi dokumen tidak valid');
  const out = { pembukaan: adartText_(isi.pembukaan, 6000, 'Pembukaan', true), bab: [], penutup: adartText_(isi.penutup, 6000, 'Penutup', true) };
  adartArr_(isi.bab, 60, 'Bab').forEach(function (b, i) {
    if (!isPlainObj_(b)) throw new ApiError('VALIDATION_ERROR', 'Bab ' + (i + 1) + ' tidak valid');
    const bab = { judul: adartText_(b.judul, 200, 'Judul bab ' + (i + 1)), pasal: [] };
    adartArr_(b.pasal, 80, 'Pasal').forEach(function (ps, j) {
      if (!isPlainObj_(ps)) throw new ApiError('VALIDATION_ERROR', 'Pasal tidak valid');
      const pasal = { judul: adartText_(ps.judul, 200, 'Judul pasal', true), ayat: [] };
      adartArr_(ps.ayat, 40, 'Ayat').forEach(function (a) {
        if (!isPlainObj_(a)) throw new ApiError('VALIDATION_ERROR', 'Ayat tidak valid');
        pasal.ayat.push({ teks: adartText_(a.teks, 4000, 'Isi ayat', true), poin: adartArr_(a.poin, 40, 'Poin').map(function (t) { return adartText_(t, 2000, 'Isi poin'); }) });
      });
      bab.pasal.push(pasal);
    });
    out.bab.push(bab);
  });
  return out;
}

function adartDocParam_(p) {
  const d = validateFields_({ dokumen: { t: 'enum', values: ADART_DOCS, required: true, upper: true } }, p, false);
  return d.dokumen;
}

function adartRows_(dok) {
  return dbAll_('AD_ART').filter(function (r) { return String(r.dokumen) === dok; }).sort(function (a, b) { return Number(a.bagian) - Number(b.bagian); });
}

function portalGetAdArt_(ctx, p) {
  const dok = adartDocParam_(p), rows = adartRows_(dok);
  if (!rows.length) return { dokumen: dok, versi: '', updated_at: '', updated_by: '', isi: { pembukaan: '', bab: [], penutup: '' } };
  let isi;
  try { isi = JSON.parse(rows.map(function (r) { return String(r.konten); }).join('')); } catch (e) { throw new Error('Isi ' + dok + ' di sheet AD_ART rusak'); }
  return { dokumen: dok, versi: String(rows[0].versi), updated_at: String(rows[0].updated_at), updated_by: String(rows[0].updated_by), isi: isi };
}

function portalSaveAdArt_(ctx, p) {
  const dok = adartDocParam_(p);
  const isi = validateAdArt_(p.isi);
  const base = typeof p.base_versi === 'string' ? p.base_versi : '';
  const rows = adartRows_(dok), cur = rows.length ? String(rows[0].versi) : '';
  if (cur !== base) throw new ApiError('CONFLICT', 'Dokumen sudah diubah oleh pengurus lain. Muat ulang halaman lalu terapkan perubahan Anda kembali.');
  const json = JSON.stringify(isi);
  if (json.length > ADART_MAX_JSON) throw new ApiError('VALIDATION_ERROR', 'Dokumen terlalu panjang');
  const versi = nowIso_(), parts = [];
  for (let i = 0; i < json.length; i += ADART_CHUNK) parts.push(json.slice(i, i + ADART_CHUNK));
  parts.forEach(function (chunk, i) {
    const id = dok + ':' + (i + 1), row = { id: id, dokumen: dok, bagian: i + 1, konten: chunk, versi: versi, updated_at: versi, updated_by: ctx.email };
    if (dbRowOfKey_('AD_ART', id)) dbUpdate_('AD_ART', id, row); else dbInsert_('AD_ART', row);
  });
  rows.filter(function (r) { return Number(r.bagian) > parts.length; }).sort(function (a, b) { return b.__row - a.__row; })
    .forEach(function (r) { dbDelete_('AD_ART', String(r.id)); });
  audit_(ctx, 'adart.save', dok, 'SUCCESS', { chars: json.length, bab: isi.bab.length });
  return { dokumen: dok, versi: versi, updated_at: versi, updated_by: ctx.email };
}

// ---------- Kalender Program Kerja ----------
const KAL_STATUS = ['PENGAJUAN', 'DISETUJUI', 'DITOLAK'];

function kalSpec_(withDept) {
  const s = {
    judul: { t: 'str', required: true, max: 120 }, deskripsi: { t: 'str', max: 1000, def: '' },
    tanggal_mulai: { t: 'date', required: true }, tanggal_selesai: { t: 'date', required: true }
  };
  if (withDept) s.departemen = { t: 'str', required: true, max: 40 };
  return s;
}

/** Tanggal (YYYY-MM-DD) dibaca tahan-banting: sel bertipe Date dari Sheets diubah ke tanggal lokal-WIB. */
function kalDate_(v) {
  const s = String(v === undefined || v === null ? '' : v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return isNaN(d.getTime()) ? '' : new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function kalItem_(r, me) {
  const mgr = me.perm === 'PERM1', mine = String(r.diajukan_oleh).toLowerCase() === me.email;
  const o = {
    id: String(r.id), tahun: Number(r.tahun), judul: String(r.judul), deskripsi: String(r.deskripsi || ''), departemen: String(r.departemen || ''),
    tanggal_mulai: kalDate_(r.tanggal_mulai), tanggal_selesai: kalDate_(r.tanggal_selesai), status: String(r.status).toUpperCase(),
    mine: mine, updated_at: String(r.updated_at || '')
  };
  if (mgr || mine) { o.catatan_keputusan = String(r.catatan_keputusan || ''); }
  if (mgr) { o.diajukan_oleh = String(r.diajukan_oleh || ''); o.diputuskan_oleh = String(r.diputuskan_oleh || ''); }
  return o;
}

function portalGetKalender_(ctx, p) {
  const per = portalPeriode_();
  const d = validateFields_({ tahun: { t: 'int', min: 2000, max: 2100, def: per.tahun } }, p, false);
  const me = ctx.user;
  const items = dbAll_('KALENDER').filter(function (r) { return Number(r.tahun) === d.tahun; }).filter(function (r) {
    const st = String(r.status).toUpperCase();
    if (me.perm === 'PERM1') return true;
    if (st === 'DISETUJUI') return true;
    return me.perm === 'PERM2' && (String(r.diajukan_oleh).toLowerCase() === me.email || (me.departemen && String(r.departemen) === me.departemen));
  }).map(function (r) { return kalItem_(r, me); })
    .sort(function (a, b) { return a.tanggal_mulai < b.tanggal_mulai ? -1 : a.tanggal_mulai > b.tanggal_mulai ? 1 : 0; });
  return { tahun: d.tahun, periode: per, items: items };
}

function kalCheckRange_(d) {
  if (d.tanggal_selesai < d.tanggal_mulai) throw new ApiError('VALIDATION_ERROR', 'Tanggal selesai tidak boleh sebelum tanggal mulai');
  if (d.tanggal_mulai.slice(0, 4) !== d.tanggal_selesai.slice(0, 4)) throw new ApiError('VALIDATION_ERROR', 'Rentang tanggal harus berada dalam satu tahun');
  const days = (Date.parse(d.tanggal_selesai) - Date.parse(d.tanggal_mulai)) / 86400000 + 1;
  if (days > 60) throw new ApiError('VALIDATION_ERROR', 'Rentang tanggal maksimum 60 hari');
}

function kalOverlaps_(d, exceptId) {
  return dbAll_('KALENDER').filter(function (r) {
    return String(r.status).toUpperCase() === 'DISETUJUI' && String(r.id) !== String(exceptId || '') &&
      kalDate_(r.tanggal_mulai) <= d.tanggal_selesai && d.tanggal_mulai <= kalDate_(r.tanggal_selesai);
  });
}
function kalConflictError_(list) {
  const names = list.slice(0, 3).map(function (r) { return '"' + r.judul + '" (' + (r.departemen || '-') + ', ' + kalDate_(r.tanggal_mulai) + ' s.d. ' + kalDate_(r.tanggal_selesai) + ')'; });
  return new ApiError('CONFLICT', 'Bentrok dengan program yang sudah disetujui: ' + names.join('; ') + (list.length > 3 ? ' dan lainnya' : '') + '.');
}
function kalDeptOk_(dept) {
  const opts = portalOptionsAll_().filter(function (o) { return o.kind === 'departemen'; });
  if (opts.length && !opts.some(function (o) { return o.value === dept; })) throw new ApiError('VALIDATION_ERROR', 'Departemen tidak ada di daftar opsi');
}

function portalRequestKalender_(ctx, p) {
  const me = ctx.user;
  if (!me.departemen) throw new ApiError('FORBIDDEN', 'Departemen Anda belum diatur di sheet PORTAL_USERS. Hubungi Sekretaris.');
  const d = validateFields_(kalSpec_(false), p.data, false);
  kalCheckRange_(d);
  const per = portalPeriode_();
  if (Number(d.tanggal_mulai.slice(0, 4)) !== per.tahun) throw new ApiError('VALIDATION_ERROR', 'Pengajuan hanya untuk tahun periode ' + per.tahun);
  if (d.tanggal_mulai < todayWib_()) throw new ApiError('VALIDATION_ERROR', 'Tanggal mulai tidak boleh di masa lalu');
  const pending = dbAll_('KALENDER').filter(function (r) { return String(r.status).toUpperCase() === 'PENGAJUAN' && String(r.diajukan_oleh).toLowerCase() === me.email; });
  if (pending.length >= 20) throw new ApiError('VALIDATION_ERROR', 'Terlalu banyak pengajuan yang belum diputuskan (maksimum 20)');
  const now = nowIso_(), id = Utilities.getUuid();
  dbInsert_('KALENDER', { id: id, tahun: Number(d.tanggal_mulai.slice(0, 4)), judul: d.judul, deskripsi: d.deskripsi, departemen: me.departemen,
    tanggal_mulai: d.tanggal_mulai, tanggal_selesai: d.tanggal_selesai, status: 'PENGAJUAN', diajukan_oleh: me.email, catatan_keputusan: '', diputuskan_oleh: '', created_at: now, updated_at: now });
  audit_(ctx, 'kalender.request', id, 'SUCCESS', {});
  return { id: id, bentrok: kalOverlaps_(d, id).length };
}

function portalCancelKalender_(ctx, p) {
  const d = validateFields_({ id: { t: 'str', required: true, max: 64 } }, p, false);
  const row = dbFind_('KALENDER', d.id);
  if (!row || String(row.diajukan_oleh).toLowerCase() !== ctx.user.email) throw new ApiError('NOT_FOUND', 'Pengajuan tidak ditemukan');
  if (String(row.status).toUpperCase() !== 'PENGAJUAN') throw new ApiError('CONFLICT', 'Hanya pengajuan yang belum diputuskan yang dapat dibatalkan');
  dbDelete_('KALENDER', d.id);
  audit_(ctx, 'kalender.cancel', d.id, 'SUCCESS', {});
  return {};
}

function portalDecideKalender_(ctx, p) {
  const d = validateFields_({
    id: { t: 'str', required: true, max: 64 }, keputusan: { t: 'enum', values: ['SETUJU', 'TOLAK'], required: true, upper: true },
    catatan: { t: 'str', max: 500, def: '' }, force: { t: 'bool', def: false }
  }, p, false);
  const row = dbFind_('KALENDER', d.id);
  if (!row) throw new ApiError('NOT_FOUND', 'Pengajuan tidak ditemukan');
  if (String(row.status).toUpperCase() !== 'PENGAJUAN') throw new ApiError('CONFLICT', 'Pengajuan ini sudah diputuskan');
  if (d.keputusan === 'TOLAK' && !d.catatan) throw new ApiError('VALIDATION_ERROR', 'Alasan penolakan wajib diisi');
  if (d.keputusan === 'SETUJU' && !d.force) {
    const over = kalOverlaps_({ tanggal_mulai: kalDate_(row.tanggal_mulai), tanggal_selesai: kalDate_(row.tanggal_selesai) }, d.id);
    if (over.length) throw kalConflictError_(over);
  }
  dbUpdate_('KALENDER', d.id, { status: d.keputusan === 'SETUJU' ? 'DISETUJUI' : 'DITOLAK', catatan_keputusan: d.catatan, diputuskan_oleh: ctx.email, updated_at: nowIso_() });
  audit_(ctx, 'kalender.' + (d.keputusan === 'SETUJU' ? 'approve' : 'reject'), d.id, 'SUCCESS', {});
  return {};
}

/** PERM1: buat/ubah langsung (tanpa pengajuan). Hasilnya berstatus DISETUJUI. */
function portalSaveKalender_(ctx, p) {
  const id = typeof p.id === 'string' && p.id ? p.id : '';
  const spec = kalSpec_(true); spec.force = { t: 'bool', def: false };
  const d = validateFields_(spec, p.data, false);
  kalCheckRange_(d); kalDeptOk_(d.departemen);
  if (!d.force) { const over = kalOverlaps_(d, id); if (over.length) throw kalConflictError_(over); }
  const now = nowIso_(), fields = { tahun: Number(d.tanggal_mulai.slice(0, 4)), judul: d.judul, deskripsi: d.deskripsi, departemen: d.departemen,
    tanggal_mulai: d.tanggal_mulai, tanggal_selesai: d.tanggal_selesai, status: 'DISETUJUI', updated_at: now };
  if (id) {
    const cur = dbFind_('KALENDER', id);
    if (!cur) throw new ApiError('NOT_FOUND', 'Agenda tidak ditemukan');
    if (String(cur.status).toUpperCase() !== 'DISETUJUI') { fields.diputuskan_oleh = ctx.email; fields.catatan_keputusan = ''; }
    dbUpdate_('KALENDER', id, fields);
    audit_(ctx, 'kalender.update', id, 'SUCCESS', {});
    return { id: id };
  }
  const nid = Utilities.getUuid();
  dbInsert_('KALENDER', Object.assign({ id: nid, diajukan_oleh: ctx.email, catatan_keputusan: '', diputuskan_oleh: ctx.email, created_at: now }, fields));
  audit_(ctx, 'kalender.create', nid, 'SUCCESS', {});
  return { id: nid };
}

function portalDeleteKalender_(ctx, p) {
  const d = validateFields_({ id: { t: 'str', required: true, max: 64 } }, p, false);
  dbDelete_('KALENDER', d.id);
  audit_(ctx, 'kalender.delete', d.id, 'SUCCESS', {});
  return {};
}
