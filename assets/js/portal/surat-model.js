/**
 * portal/surat-model.js — definisi 14 jenis surat HIMATIKA (murni data + fungsi, tanpa DOM).
 * Setiap templat: { id, nama, desc, fields[], defaults(), build(v) -> blocks[] }.
 * "blocks" adalah model dokumen netral yang dirender menjadi .tex (surat-tex.js) dan pratinjau/PDF HTML (page-buat-surat.js).
 *
 * Jenis field: text | textarea | date | lines (satu butir per baris) | check | rows (tabel isian: cols[{k,label,area?}]).
 * Teks mendukung **tebal** dan //miring//.
 */

export const MARKER = '{{NOMOR SURAT}}';
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function tglID(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? parseInt(m[3], 10) + ' ' + BULAN[parseInt(m[2], 10) - 1] + ' ' + m[1] : String(iso || '');
}
export function hariIni() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const paras = (s) => String(s || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => ({ t: 'p', text: x }));
const rowsOf = (a, keys) => (Array.isArray(a) ? a : []).filter((r) => keys.some((k) => String(r[k] || '').trim())).map((r) => keys.map((k) => String(r[k] || '').trim()));
const kvRows = (a) => rowsOf(a, ['k', 'v']);
const KE = ['KESATU', 'KEDUA', 'KETIGA', 'KEEMPAT', 'KELIMA', 'KEENAM', 'KETUJUH', 'KEDELAPAN', 'KESEMBILAN', 'KESEPULUH', 'KESEBELAS', 'KEDUABELAS', 'KETIGABELAS', 'KEEMPATBELAS', 'KELIMABELAS'];
const ke = (i) => KE[i] || 'KE-' + (i + 1);

// ---------- potongan field yang dipakai ulang ----------
const SIG_COLS = [{ k: 'jabatan', label: 'Jabatan' }, { k: 'nama', label: 'Nama' }, { k: 'nim', label: 'NIM / NIP' }];
const KV_COLS = [{ k: 'k', label: 'Keterangan' }, { k: 'v', label: 'Isi' }];
const sig = (jabatan, nama, nim) => ({ jabatan: jabatan, nama: nama || '', nim: nim || '' });
const fNomor = [
  { k: 'nomor', label: 'Nomor surat', type: 'text', hint: 'Biarkan {{NOMOR SURAT}} agar nomor terisi otomatis di menu Nomor Surat.' },
  { k: 'kota', label: 'Kota', type: 'text' }, { k: 'tanggal', label: 'Tanggal surat', type: 'date' }
];
const fTtd = [
  { k: 'ttd', label: 'Penandatangan', type: 'rows', cols: SIG_COLS, hint: 'Boleh lebih dari dua. Kosongkan nama bila diisi tanda tangan basah.' },
  { k: 'mengetahui', label: 'Mengetahui (opsional)', type: 'rows', cols: SIG_COLS, max: 1 }
];
const baseDef = (extra) => Object.assign({ nomor: MARKER, kota: 'Lampung Selatan', tanggal: hariIni(), mengetahui: [] }, extra);
const ttdDua = () => [sig('Ketua Umum'), sig('Sekretaris Umum')];

function ttdBlock(v, o) {
  const signers = (v.ttd || []).filter((s) => String(s.jabatan || '').trim() || String(s.nama || '').trim()).map((s) => ({ jabatan: String(s.jabatan || '').trim(), nama: String(s.nama || '').trim(), nim: String(s.nim || '').trim() }));
  const m = (v.mengetahui || []).filter((s) => String(s.jabatan || '').trim() || String(s.nama || '').trim()).map((s) => ({ jabatan: String(s.jabatan || '').trim(), nama: String(s.nama || '').trim(), nim: String(s.nim || '').trim() }))[0] || null;
  const out = [];
  if (o && o.tgl) out.push({ t: 'tglttd', text: (v.kota || '') + ', ' + tglID(v.tanggal) });
  if (signers.length || m) out.push({ t: 'ttd', signers: signers, mengetahui: m, materai: !!(o && o.materai) });
  return out;
}
function identitas(v, hal, lampiran) { return { t: 'identitas', nomor: v.nomor || '', lampiran: lampiran || v.lampiran || '-', hal: hal, kota: v.kota || '', tanggal: tglID(v.tanggal) }; }
const kepada = (v) => ({ t: 'kepada', lines: lines(v.kepada) });
const judulNomor = (judul, v) => { const b = [{ t: 'judul', text: judul }]; if (String(v.nomor || '').trim()) b.push({ t: 'nomorjudul', text: v.nomor.trim() }); return b; };
const kvBlock = (rows, indent) => (rows.length ? [{ t: 'kv', rows: rows, indent: indent !== false }] : []);
const olBlock = (items) => (items.length ? [{ t: 'ol', items: items, style: '1' }] : []);

// ---------- 14 jenis surat ----------
export const TEMPLATES = [
  {
    id: 'undangan', nama: 'Surat Undangan', desc: 'Undangan rapat / kegiatan.',
    fields: [...fNomor, { k: 'lampiran', label: 'Lampiran', type: 'text' }, { k: 'hal', label: 'Hal', type: 'text' }, { k: 'kepada', label: 'Kepada Yth.', type: 'textarea', hint: 'Satu baris per baris alamat.' },
      { k: 'pembuka', label: 'Paragraf pembuka', type: 'textarea' }, { k: 'acara', label: 'Detail acara', type: 'rows', cols: KV_COLS }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ lampiran: '-', hal: 'Undangan Rapat', kepada: 'Seluruh Pengurus HIMATIKA ITERA\ndi Tempat',
      pembuka: 'Sehubungan dengan akan dilaksanakannya rapat koordinasi Himpunan Mahasiswa Matematika Institut Teknologi Sumatera, kami mengundang Saudara/i untuk hadir pada:',
      acara: [{ k: 'Hari/Tanggal', v: '' }, { k: 'Waktu', v: '' }, { k: 'Tempat', v: '' }, { k: 'Agenda', v: '' }],
      penutup: 'Demikian undangan ini kami sampaikan. Atas perhatian dan kehadiran Saudara/i, kami ucapkan terima kasih.', ttd: ttdDua() }),
    build: (v) => [identitas(v, v.hal), kepada(v), { t: 'p', text: 'Dengan hormat,' }, ...paras(v.pembuka), ...kvBlock(kvRows(v.acara)), ...paras(v.penutup), ...ttdBlock(v)]
  },
  {
    id: 'pemateri', nama: 'Surat Permohonan Pemateri dan Peminjaman', desc: 'Memohon kesediaan pemateri sekaligus peminjaman tempat/fasilitas.',
    fields: [...fNomor, { k: 'lampiran', label: 'Lampiran', type: 'text' }, { k: 'hal', label: 'Hal', type: 'text' }, { k: 'kepada', label: 'Kepada Yth.', type: 'textarea' },
      { k: 'pembuka', label: 'Paragraf pembuka', type: 'textarea' }, { k: 'acara', label: 'Detail kegiatan', type: 'rows', cols: KV_COLS },
      { k: 'pinjam_intro', label: 'Kalimat pengantar peminjaman', type: 'textarea' }, { k: 'pinjam', label: 'Daftar yang dipinjam', type: 'lines', hint: 'Satu butir per baris. Kosongkan bila tidak ada peminjaman.' },
      { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ lampiran: '-', hal: 'Permohonan Pemateri dan Peminjaman Tempat', kepada: 'Bapak/Ibu ......\ndi Tempat',
      pembuka: 'Dalam rangka pelaksanaan kegiatan yang diselenggarakan oleh Himpunan Mahasiswa Matematika Institut Teknologi Sumatera, kami memohon kesediaan Bapak/Ibu untuk menjadi pemateri pada:',
      acara: [{ k: 'Kegiatan', v: '' }, { k: 'Tema', v: '' }, { k: 'Hari/Tanggal', v: '' }, { k: 'Waktu', v: '' }, { k: 'Tempat', v: '' }],
      pinjam_intro: 'Selain itu, kami memohon izin peminjaman fasilitas berikut untuk menunjang kegiatan tersebut:', pinjam: '',
      penutup: 'Demikian permohonan ini kami sampaikan. Atas perhatian dan kesediaan Bapak/Ibu, kami ucapkan terima kasih.', ttd: ttdDua() }),
    build: (v) => [identitas(v, v.hal), kepada(v), { t: 'p', text: 'Dengan hormat,' }, ...paras(v.pembuka), ...kvBlock(kvRows(v.acara)),
      ...(lines(v.pinjam).length ? [...paras(v.pinjam_intro), ...olBlock(lines(v.pinjam))] : []), ...paras(v.penutup), ...ttdBlock(v)]
  },
  {
    id: 'sk', nama: 'Surat Keputusan', desc: 'Menimbang, Mengingat, Memutuskan; jumlah poin bebas; lampiran daftar nama.',
    fields: [{ k: 'nomor', label: 'Nomor surat', type: 'text', hint: 'Biarkan {{NOMOR SURAT}} agar nomor terisi otomatis.' }, { k: 'tentang', label: 'Tentang', type: 'text' }, { k: 'pejabat', label: 'Yang menetapkan', type: 'text' },
      { k: 'menimbang', label: 'Menimbang', type: 'lines', hint: 'Satu butir per baris (a, b, c, …). Awali dengan "bahwa".' }, { k: 'mengingat', label: 'Mengingat', type: 'lines', hint: 'Satu butir per baris.' },
      { k: 'diktum', label: 'Memutuskan — Menetapkan', type: 'lines', hint: 'Satu diktum per baris → KESATU, KEDUA, … (jumlah bebas).' },
      { k: 'lampiran_judul', label: 'Judul lampiran (opsional)', type: 'text' }, { k: 'lampiran', label: 'Isi lampiran', type: 'rows', cols: [{ k: 'nama', label: 'Nama' }, { k: 'nim', label: 'NIM' }, { k: 'jabatan', label: 'Jabatan' }] },
      { k: 'kota', label: 'Ditetapkan di', type: 'text' }, { k: 'tanggal', label: 'Pada tanggal', type: 'date' }, ...fTtd],
    defaults: () => baseDef({ tentang: '', pejabat: 'KETUA UMUM HIMPUNAN MAHASISWA MATEMATIKA INSTITUT TEKNOLOGI SUMATERA',
      menimbang: 'bahwa ...\nbahwa ...', mengingat: 'Anggaran Dasar dan Anggaran Rumah Tangga HIMATIKA ITERA;\nProgram Kerja HIMATIKA ITERA.',
      diktum: 'Menetapkan susunan ... sebagaimana tercantum dalam lampiran keputusan ini.\nKeputusan ini berlaku sejak tanggal ditetapkan, dengan ketentuan apabila terdapat kekeliruan akan diperbaiki sebagaimana mestinya.',
      lampiran_judul: '', lampiran: [{ nama: '', nim: '', jabatan: '' }], ttd: [sig('Ketua Umum')] }),
    build: (v) => {
      const b = [{ t: 'judul', text: 'SURAT KEPUTUSAN' }];
      if (String(v.nomor || '').trim()) b.push({ t: 'nomorjudul', text: v.nomor.trim() });
      b.push({ t: 'subjudul', text: 'TENTANG' });
      if (String(v.tentang || '').trim()) b.push({ t: 'subjudul', text: String(v.tentang).toUpperCase() });
      if (String(v.pejabat || '').trim()) b.push({ t: 'subjudul', text: String(v.pejabat).toUpperCase() });
      if (lines(v.menimbang).length) b.push({ t: 'butir', label: 'Menimbang', items: lines(v.menimbang) });
      if (lines(v.mengingat).length) b.push({ t: 'butir', label: 'Mengingat', items: lines(v.mengingat) });
      b.push({ t: 'subjudul', text: 'MEMUTUSKAN' }, { t: 'p', text: '**Menetapkan :**' });
      lines(v.diktum).forEach((d, i) => b.push({ t: 'diktum', label: ke(i), text: d }));
      b.push({ t: 'kv', rows: [['Ditetapkan di', v.kota || ''], ['Pada tanggal', tglID(v.tanggal)]], indent: false }, ...ttdBlock(v));
      const lamp = rowsOf(v.lampiran, ['nama', 'nim', 'jabatan']);
      if (lamp.length) b.push({ t: 'pagebreak' }, { t: 'judul', text: String(v.lampiran_judul || 'LAMPIRAN').toUpperCase() }, { t: 'tabel', cols: [{ h: 'Nama' }, { h: 'NIM', narrow: true }, { h: 'Jabatan' }], rows: lamp });
      return b;
    }
  },
  {
    id: 'pemberitahuan', nama: 'Surat Pemberitahuan', desc: 'Pemberitahuan resmi kepada pihak tertentu.',
    fields: [...fNomor, { k: 'lampiran', label: 'Lampiran', type: 'text' }, { k: 'hal', label: 'Hal', type: 'text' }, { k: 'kepada', label: 'Kepada Yth.', type: 'textarea' }, { k: 'isi', label: 'Isi pemberitahuan', type: 'textarea', hint: 'Pisahkan paragraf dengan baris kosong.' },
      { k: 'poin', label: 'Butir pemberitahuan (opsional)', type: 'lines' }, { k: 'detail', label: 'Detail (opsional)', type: 'rows', cols: KV_COLS }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ lampiran: '-', hal: 'Pemberitahuan', kepada: 'Seluruh Anggota HIMATIKA ITERA\ndi Tempat', isi: 'Sehubungan dengan ..., dengan ini kami memberitahukan bahwa:', poin: '', detail: [{ k: '', v: '' }],
      penutup: 'Demikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama Saudara/i, kami ucapkan terima kasih.', ttd: ttdDua() }),
    build: (v) => [identitas(v, v.hal), kepada(v), { t: 'p', text: 'Dengan hormat,' }, ...paras(v.isi), ...olBlock(lines(v.poin)), ...kvBlock(kvRows(v.detail)), ...paras(v.penutup), ...ttdBlock(v)]
  },
  {
    id: 'peminjaman', nama: 'Surat Peminjaman', desc: 'Peminjaman barang atau tempat.',
    fields: [...fNomor, { k: 'lampiran', label: 'Lampiran', type: 'text' }, { k: 'hal', label: 'Hal', type: 'text' }, { k: 'kepada', label: 'Kepada Yth.', type: 'textarea' }, { k: 'pembuka', label: 'Paragraf pembuka', type: 'textarea' },
      { k: 'barang', label: 'Barang / tempat', type: 'rows', cols: [{ k: 'nama', label: 'Nama barang / tempat' }, { k: 'jumlah', label: 'Jumlah' }, { k: 'ket', label: 'Keterangan' }] },
      { k: 'waktu', label: 'Waktu & penanggung jawab', type: 'rows', cols: KV_COLS }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ lampiran: '-', hal: 'Peminjaman Barang/Tempat', kepada: 'Bapak/Ibu ......\ndi Tempat', pembuka: 'Sehubungan dengan pelaksanaan kegiatan ... yang diselenggarakan oleh HIMATIKA ITERA, kami bermaksud meminjam barang/tempat berikut:',
      barang: [{ nama: '', jumlah: '', ket: '' }], waktu: [{ k: 'Waktu peminjaman', v: '' }, { k: 'Waktu pengembalian', v: '' }, { k: 'Penanggung jawab', v: '' }],
      penutup: 'Demikian surat ini kami sampaikan. Kami berjanji menjaga dan mengembalikan dalam keadaan baik. Atas perhatian dan izinnya, kami ucapkan terima kasih.', ttd: ttdDua() }),
    build: (v) => [identitas(v, v.hal), kepada(v), { t: 'p', text: 'Dengan hormat,' }, ...paras(v.pembuka),
      ...(rowsOf(v.barang, ['nama', 'jumlah', 'ket']).length ? [{ t: 'tabel', cols: [{ h: 'Nama Barang / Tempat' }, { h: 'Jumlah', narrow: true }, { h: 'Keterangan' }], rows: rowsOf(v.barang, ['nama', 'jumlah', 'ket']) }] : []),
      ...kvBlock(kvRows(v.waktu), false), ...paras(v.penutup), ...ttdBlock(v)]
  },
  {
    id: 'pernyataan', nama: 'Surat Pernyataan', desc: 'Pernyataan pribadi, opsi meterai.',
    fields: [...fNomor, { k: 'judul', label: 'Judul', type: 'text' }, { k: 'pembuka', label: 'Kalimat pembuka', type: 'text' }, { k: 'identitas', label: 'Identitas yang menyatakan', type: 'rows', cols: KV_COLS },
      { k: 'intro', label: 'Kalimat pengantar pernyataan', type: 'text' }, { k: 'poin', label: 'Butir pernyataan', type: 'lines' }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' },
      { k: 'materai', label: 'Sertakan kotak meterai', type: 'check' }, ...fTtd],
    defaults: () => baseDef({ judul: 'SURAT PERNYATAAN', pembuka: 'Saya yang bertanda tangan di bawah ini:', identitas: [{ k: 'Nama', v: '' }, { k: 'NIM', v: '' }, { k: 'Program Studi', v: '' }, { k: 'Jabatan', v: '' }],
      intro: 'Dengan ini menyatakan bahwa:', poin: '...\n...', penutup: 'Demikian surat pernyataan ini saya buat dengan sebenar-benarnya dan penuh tanggung jawab tanpa paksaan dari pihak mana pun.', materai: false, ttd: [sig('Yang menyatakan')] }),
    build: (v) => [...judulNomor(v.judul || 'SURAT PERNYATAAN', v), { t: 'p', text: v.pembuka }, ...kvBlock(kvRows(v.identitas)), { t: 'p', text: v.intro }, ...olBlock(lines(v.poin)), ...paras(v.penutup), ...ttdBlock(v, { tgl: true, materai: v.materai })]
  },
  {
    id: 'mandat', nama: 'Surat Mandat', desc: 'Pemberian mandat dari satu pihak kepada pihak lain.',
    fields: [...fNomor, { k: 'pemberi', label: 'Pemberi mandat', type: 'rows', cols: KV_COLS }, { k: 'penerima', label: 'Penerima mandat', type: 'rows', cols: KV_COLS }, { k: 'untuk', label: 'Mandat untuk', type: 'textarea' },
      { k: 'berlaku', label: 'Masa berlaku', type: 'text' }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ pemberi: [{ k: 'Nama', v: '' }, { k: 'NIM', v: '' }, { k: 'Jabatan', v: '' }], penerima: [{ k: 'Nama', v: '' }, { k: 'NIM', v: '' }, { k: 'Jabatan', v: '' }],
      untuk: 'Mewakili HIMATIKA ITERA dalam kegiatan ...', berlaku: '', penutup: 'Demikian surat mandat ini dibuat agar dapat dipergunakan sebagaimana mestinya.', ttd: [sig('Pemberi Mandat'), sig('Penerima Mandat')] }),
    build: (v) => [...judulNomor('SURAT MANDAT', v), { t: 'p', text: 'Yang bertanda tangan di bawah ini:' }, ...kvBlock(kvRows(v.pemberi)), { t: 'p', text: 'Dengan ini memberikan mandat kepada:' }, ...kvBlock(kvRows(v.penerima)),
      { t: 'p', text: 'Untuk:' }, ...paras(v.untuk), ...(String(v.berlaku || '').trim() ? [{ t: 'p', text: 'Masa berlaku mandat: ' + v.berlaku.trim() }] : []), ...paras(v.penutup), ...ttdBlock(v, { tgl: true })]
  },
  {
    id: 'tugas', nama: 'Surat Tugas', desc: 'Penugasan anggota untuk suatu kegiatan.',
    fields: [...fNomor, { k: 'pemberi', label: 'Pemberi tugas', type: 'rows', cols: KV_COLS }, { k: 'penerima', label: 'Yang ditugaskan', type: 'rows', cols: [{ k: 'nama', label: 'Nama' }, { k: 'nim', label: 'NIM' }, { k: 'jabatan', label: 'Jabatan / Departemen' }] },
      { k: 'intro', label: 'Kalimat pengantar tugas', type: 'text' }, { k: 'kegiatan', label: 'Detail tugas', type: 'rows', cols: KV_COLS }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ pemberi: [{ k: 'Nama', v: '' }, { k: 'Jabatan', v: 'Ketua Umum HIMATIKA ITERA' }], penerima: [{ nama: '', nim: '', jabatan: '' }], intro: 'Memberikan tugas kepada nama-nama yang tercantum di atas untuk melaksanakan:',
      kegiatan: [{ k: 'Kegiatan', v: '' }, { k: 'Hari/Tanggal', v: '' }, { k: 'Tempat', v: '' }], penutup: 'Demikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab.', ttd: [sig('Ketua Umum')] }),
    build: (v) => [...judulNomor('SURAT TUGAS', v), { t: 'p', text: 'Yang bertanda tangan di bawah ini:' }, ...kvBlock(kvRows(v.pemberi)), { t: 'p', text: 'Memberikan tugas kepada:' },
      ...(rowsOf(v.penerima, ['nama', 'nim', 'jabatan']).length ? [{ t: 'tabel', cols: [{ h: 'Nama' }, { h: 'NIM', narrow: true }, { h: 'Jabatan / Departemen' }], rows: rowsOf(v.penerima, ['nama', 'nim', 'jabatan']) }] : []),
      { t: 'p', text: v.intro }, ...kvBlock(kvRows(v.kegiatan)), ...paras(v.penutup), ...ttdBlock(v, { tgl: true })]
  },
  {
    id: 'keterangan', nama: 'Surat Keterangan', desc: 'Keterangan resmi tentang seseorang.',
    fields: [...fNomor, { k: 'pejabat', label: 'Yang menerangkan', type: 'rows', cols: KV_COLS }, { k: 'orang', label: 'Yang diterangkan', type: 'rows', cols: KV_COLS }, { k: 'isi', label: 'Isi keterangan', type: 'textarea' }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ pejabat: [{ k: 'Nama', v: '' }, { k: 'NIM', v: '' }, { k: 'Jabatan', v: 'Ketua Umum HIMATIKA ITERA' }], orang: [{ k: 'Nama', v: '' }, { k: 'NIM', v: '' }, { k: 'Program Studi', v: 'Matematika' }],
      isi: 'Adalah benar anggota/pengurus Himpunan Mahasiswa Matematika Institut Teknologi Sumatera yang aktif pada periode ... dan ...', penutup: 'Demikian surat keterangan ini dibuat untuk dapat dipergunakan sebagaimana mestinya.', ttd: [sig('Ketua Umum')] }),
    build: (v) => [...judulNomor('SURAT KETERANGAN', v), { t: 'p', text: 'Yang bertanda tangan di bawah ini:' }, ...kvBlock(kvRows(v.pejabat)), { t: 'p', text: 'Menerangkan bahwa:' }, ...kvBlock(kvRows(v.orang)), ...paras(v.isi), ...paras(v.penutup), ...ttdBlock(v, { tgl: true })]
  },
  {
    id: 'rekomendasi', nama: 'Surat Rekomendasi', desc: 'Rekomendasi untuk anggota (beasiswa, lomba, dll.).',
    fields: [...fNomor, { k: 'pemberi', label: 'Pemberi rekomendasi', type: 'rows', cols: KV_COLS }, { k: 'penerima', label: 'Yang direkomendasikan', type: 'rows', cols: KV_COLS }, { k: 'untuk', label: 'Direkomendasikan untuk', type: 'textarea' },
      { k: 'alasan', label: 'Alasan / penilaian', type: 'textarea', hint: 'Pisahkan paragraf dengan baris kosong.' }, { k: 'poin', label: 'Butir prestasi / pertimbangan (opsional)', type: 'lines' }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ pemberi: [{ k: 'Nama', v: '' }, { k: 'NIM', v: '' }, { k: 'Jabatan', v: 'Ketua Umum HIMATIKA ITERA' }], penerima: [{ k: 'Nama', v: '' }, { k: 'NIM', v: '' }, { k: 'Program Studi', v: 'Matematika' }],
      untuk: 'Dengan ini merekomendasikan yang bersangkutan untuk mengikuti ...', alasan: 'Selama menjadi bagian dari HIMATIKA ITERA, yang bersangkutan menunjukkan ...', poin: '',
      penutup: 'Demikian surat rekomendasi ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.', ttd: [sig('Ketua Umum')] }),
    build: (v) => [...judulNomor('SURAT REKOMENDASI', v), { t: 'p', text: 'Yang bertanda tangan di bawah ini:' }, ...kvBlock(kvRows(v.pemberi)), { t: 'p', text: 'Dengan ini memberikan rekomendasi kepada:' }, ...kvBlock(kvRows(v.penerima)),
      ...paras(v.untuk), ...paras(v.alasan), ...olBlock(lines(v.poin)), ...paras(v.penutup), ...ttdBlock(v, { tgl: true })]
  },
  {
    id: 'balasan', nama: 'Surat Balasan', desc: 'Menjawab surat yang diterima.',
    fields: [...fNomor, { k: 'lampiran', label: 'Lampiran', type: 'text' }, { k: 'hal', label: 'Hal', type: 'text' }, { k: 'kepada', label: 'Kepada Yth.', type: 'textarea' },
      { k: 'rujuk_nomor', label: 'Nomor surat yang dibalas', type: 'text' }, { k: 'rujuk_tanggal', label: 'Tanggal surat yang dibalas', type: 'text' }, { k: 'rujuk_hal', label: 'Perihal surat yang dibalas', type: 'text' },
      { k: 'isi', label: 'Isi balasan', type: 'textarea', hint: 'Pisahkan paragraf dengan baris kosong.' }, { k: 'poin', label: 'Butir (opsional)', type: 'lines' }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ lampiran: '-', hal: 'Balasan Surat', kepada: 'Pihak ......\ndi Tempat', rujuk_nomor: '', rujuk_tanggal: '', rujuk_hal: '', isi: 'Berkenaan dengan hal tersebut, kami menyampaikan bahwa ...', poin: '',
      penutup: 'Demikian surat balasan ini kami sampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.', ttd: ttdDua() }),
    build: (v) => [identitas(v, v.hal), kepada(v), { t: 'p', text: 'Dengan hormat,' },
      { t: 'p', text: 'Menindaklanjuti surat Saudara Nomor ' + (v.rujuk_nomor || '...') + ' tanggal ' + (v.rujuk_tanggal || '...') + ' perihal **' + (v.rujuk_hal || '...') + '**, dengan ini kami sampaikan bahwa:' },
      ...paras(v.isi), ...olBlock(lines(v.poin)), ...paras(v.penutup), ...ttdBlock(v)]
  },
  {
    id: 'spd', nama: 'Surat Perintah Perjalanan', desc: 'Perintah perjalanan dinas/kegiatan.',
    fields: [...fNomor, { k: 'dasar', label: 'Dasar', type: 'lines', hint: 'Satu butir per baris.' }, { k: 'penerima', label: 'Yang diperintahkan', type: 'rows', cols: [{ k: 'nama', label: 'Nama' }, { k: 'nim', label: 'NIM' }, { k: 'jabatan', label: 'Jabatan' }] },
      { k: 'detail', label: 'Detail perjalanan', type: 'rows', cols: KV_COLS }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ dasar: 'Program Kerja HIMATIKA ITERA\nUndangan/surat tugas ...', penerima: [{ nama: '', nim: '', jabatan: '' }],
      detail: [{ k: 'Tujuan', v: '' }, { k: 'Keperluan', v: '' }, { k: 'Berangkat', v: '' }, { k: 'Kembali', v: '' }, { k: 'Alat angkut', v: '' }, { k: 'Pembiayaan', v: '' }],
      penutup: 'Demikian surat perintah perjalanan ini dibuat untuk dilaksanakan dengan penuh tanggung jawab dan melaporkan hasilnya setelah kembali.', ttd: [sig('Ketua Umum')] }),
    build: (v) => [...judulNomor('SURAT PERINTAH PERJALANAN', v), ...(lines(v.dasar).length ? [{ t: 'butir', label: 'Dasar', items: lines(v.dasar) }] : []), { t: 'subjudul', text: 'MEMERINTAHKAN' }, { t: 'p', text: 'Kepada:' },
      ...(rowsOf(v.penerima, ['nama', 'nim', 'jabatan']).length ? [{ t: 'tabel', cols: [{ h: 'Nama' }, { h: 'NIM', narrow: true }, { h: 'Jabatan' }], rows: rowsOf(v.penerima, ['nama', 'nim', 'jabatan']) }] : []),
      { t: 'p', text: 'Untuk melaksanakan perjalanan dengan keterangan:' }, ...kvBlock(kvRows(v.detail)), ...paras(v.penutup), ...ttdBlock(v, { tgl: true })]
  },
  {
    id: 'perjanjian', nama: 'Perjanjian Kerja', desc: 'Perjanjian kerja dua pihak dengan pasal-pasal.',
    fields: [...fNomor, { k: 'pembuka', label: 'Kalimat pembuka', type: 'textarea' }, { k: 'pihak1', label: 'Pihak Pertama', type: 'rows', cols: KV_COLS }, { k: 'pihak2', label: 'Pihak Kedua', type: 'rows', cols: KV_COLS },
      { k: 'intro', label: 'Kalimat pengantar pasal', type: 'textarea' }, { k: 'pasal', label: 'Pasal-pasal', type: 'rows', cols: [{ k: 'judul', label: 'Judul pasal' }, { k: 'isi', label: 'Isi pasal', area: true }], hint: 'Penomoran Pasal 1, 2, 3, … otomatis; jumlah bebas.' },
      { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ pembuka: 'Pada hari ini ..., tanggal ..., bertempat di ..., yang bertanda tangan di bawah ini:', pihak1: [{ k: 'Nama', v: '' }, { k: 'Jabatan', v: '' }, { k: 'Alamat', v: '' }], pihak2: [{ k: 'Nama', v: '' }, { k: 'Jabatan/Pekerjaan', v: '' }, { k: 'Alamat', v: '' }],
      intro: 'Pihak Pertama dan Pihak Kedua sepakat mengikatkan diri dalam perjanjian kerja dengan ketentuan sebagai berikut:',
      pasal: [{ judul: 'Ruang Lingkup Pekerjaan', isi: 'Pihak Pertama memberikan pekerjaan kepada Pihak Kedua berupa ...' }, { judul: 'Jangka Waktu', isi: 'Perjanjian ini berlaku sejak tanggal ... sampai dengan ...' }, { judul: 'Hak dan Kewajiban', isi: '...' }, { judul: 'Penutup', isi: 'Hal-hal yang belum diatur akan diselesaikan secara musyawarah untuk mufakat.' }],
      penutup: 'Demikian perjanjian ini dibuat rangkap dua bermeterai cukup dan masing-masing mempunyai kekuatan hukum yang sama.', ttd: [sig('PIHAK PERTAMA'), sig('PIHAK KEDUA')] }),
    build: (v) => {
      const b = [...judulNomor('SURAT PERJANJIAN KERJA', v), ...paras(v.pembuka), ...kvBlock(kvRows(v.pihak1)), { t: 'p', text: 'Selanjutnya disebut **PIHAK PERTAMA**.' }, ...kvBlock(kvRows(v.pihak2)), { t: 'p', text: 'Selanjutnya disebut **PIHAK KEDUA**.' }, ...paras(v.intro)];
      rowsOf(v.pasal, ['judul', 'isi']).forEach((p, i) => { b.push({ t: 'subjudul', text: 'Pasal ' + (i + 1) }); if (p[0]) b.push({ t: 'subjudul', text: p[0].toUpperCase() }); paras(p[1]).forEach((x) => b.push(x)); });
      b.push(...paras(v.penutup), ...ttdBlock(v, { tgl: true }));
      return b;
    }
  },
  {
    id: 'pengantar', nama: 'Surat Pengantar', desc: 'Pengantar penyerahan berkas.',
    fields: [...fNomor, { k: 'lampiran', label: 'Lampiran', type: 'text' }, { k: 'hal', label: 'Hal', type: 'text' }, { k: 'kepada', label: 'Kepada Yth.', type: 'textarea' }, { k: 'pembuka', label: 'Paragraf pembuka', type: 'textarea' },
      { k: 'berkas', label: 'Daftar berkas', type: 'rows', cols: [{ k: 'nama', label: 'Nama berkas' }, { k: 'jumlah', label: 'Jumlah' }, { k: 'ket', label: 'Keterangan' }] }, { k: 'penutup', label: 'Paragraf penutup', type: 'textarea' }, ...fTtd],
    defaults: () => baseDef({ lampiran: '1 (satu) berkas', hal: 'Pengantar', kepada: 'Bapak/Ibu ......\ndi Tempat', pembuka: 'Bersama surat ini kami mengantarkan berkas sebagai berikut:', berkas: [{ nama: '', jumlah: '', ket: '' }],
      penutup: 'Mohon berkas tersebut dapat diterima dan diproses sebagaimana mestinya. Atas perhatian Bapak/Ibu, kami ucapkan terima kasih.', ttd: ttdDua() }),
    build: (v) => [identitas(v, v.hal), kepada(v), { t: 'p', text: 'Dengan hormat,' }, ...paras(v.pembuka),
      ...(rowsOf(v.berkas, ['nama', 'jumlah', 'ket']).length ? [{ t: 'tabel', cols: [{ h: 'Nama Berkas' }, { h: 'Jumlah', narrow: true }, { h: 'Keterangan' }], rows: rowsOf(v.berkas, ['nama', 'jumlah', 'ket']) }] : []), ...paras(v.penutup), ...ttdBlock(v)]
  }
];

export const byId = (id) => TEMPLATES.find((t) => t.id === id) || null;
