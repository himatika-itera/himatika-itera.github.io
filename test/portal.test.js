/**
 * Uji Portal Anggota di Chromium (Playwright). Backend & Firebase DITIRUKAN; yang diuji: tombol Login publik, alur login/sesi,
 * pembatasan menu per PERM, pembaca & editor AD/ART, kalender (ajukan/setujui), CSP, tanpa galat konsol.
 * Jalankan: node test/portal.test.js   (SHOTS=<dir>, ONLY=<teks>)
 */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
const API = 'https://script.google.com/macros/s/TEST/exec';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || /\/(apps-script|test|docs)\//.test(p)) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
const ok = (data) => ({ success: true, message: 'Request berhasil', data, error: null });
const err = (code, message) => ({ success: false, message, data: null, error: { code, message } });
const FBCFG = "FIREBASE: { apiKey: 'AIza" + 'x'.repeat(35) + "', authDomain: 'himatika-test.firebaseapp.com', projectId: 'himatika-test', appId: '1:123456789:web:abcdef123456' }";
const PW = 'Sandi-Benar-123!';
const YEAR = 2099;
const ISI = { pembukaan: 'Dengan rahmat Tuhan', bab: [{ judul: 'Ketentuan Umum', pasal: [{ judul: 'Nama', ayat: [{ teks: 'Himpunan bernama HIMATIKA.', poin: [] }] }, { judul: '', ayat: [{ teks: 'Ayat satu <b>x</b>', poin: ['poin a', 'poin b'] }, { teks: 'Ayat dua', poin: [] }] }] }], penutup: '' };

function backend(perm, dept) {
  const me = { email: perm.toLowerCase() + '@itera.ac.id', nama: 'Uji ' + perm, perm, departemen: dept || '' };
  const S = { calls: [], adart: { AD: { versi: 'v1', updated_at: new Date().toISOString(), updated_by: 'x@y', isi: JSON.parse(JSON.stringify(ISI)) }, ART: null }, kal: [
    { id: 'k1', tahun: YEAR, judul: 'Seminar Nasional', deskripsi: 'Besar', departemen: 'PSDM', tanggal_mulai: YEAR + '-03-10', tanggal_selesai: YEAR + '-03-11', status: 'DISETUJUI', mine: false },
    { id: 'k2', tahun: YEAR, judul: 'Pelatihan', deskripsi: '', departemen: 'Kominfo', tanggal_mulai: YEAR + '-04-05', tanggal_selesai: YEAR + '-04-05', status: 'PENGAJUAN', mine: false, diajukan_oleh: 'k@itera.ac.id' }] };
  S.surat = [{ id: 's1', pemohon: 'perm2@itera.ac.id', departemen: 'PSDM', tujuan: 'Dosen Pembina', kode_tujuan: 'A', jenis_surat: 'SU', perihal: 'Undangan Rapat', status: 'PENGAJUAN', nomor_surat: '', nama_file: 'a.docx', catatan_keputusan: '', created_at: new Date().toISOString(), mine: perm === 'PERM2', ada_hasil: false }];
  S.nomor = [{ id: 'SU|2099:1', nomor_surat: '001/SU/A/PSDM/HIMATIKA-ITERA/Kabinet Uji/2099', jenis_surat: 'SU', kode_tujuan: 'A', departemen: 'PSDM', tahun: 2099, tujuan: 'X', perihal: 'Arsip', tanggal: '2099-01-01', diberikan_oleh: 'a', sumber: 'SISTEM' }];
  S.handle = (b) => {
    const a = b.action, p = b.payload || {}; S.calls.push({ action: a, payload: p });
    if (!/^FBTOKEN\./.test(String(b.firebase_id_token || ''))) return err('UNAUTHENTICATED', 'Token Firebase tidak ada');
    if (a === 'portalCreateSession') return ok({ application_token: 'PORTAL.TOKEN', expires_at: Date.now() + 1800000, user: me, periode: { tahun: YEAR, kabinet: 'Kabinet Uji' } });
    if (b.application_token !== 'PORTAL.TOKEN') return err('UNAUTHENTICATED', 'Sesi tidak valid');
    const per = (perm === 'PERM1');
    switch (a) {
      case 'portalGetProfile': return ok({ user: me, session_expires_at: Date.now() + 1500000, periode: { tahun: YEAR, kabinet: 'Kabinet Uji' } });
      case 'portalLogout': return ok({});
      case 'portalGetOptions': return ok({ options: { departemen: [{ value: 'PSDM', label: 'Pengembangan SDM', urutan: 1, aktif: true }, { value: 'Kominfo', label: 'Komunikasi dan Informasi', urutan: 2, aktif: true }], kode_tujuan: [{ value: 'A', label: 'A — Prodi' }], jenis_surat: [{ value: 'SU', label: 'Surat Undangan' }] }, settings: per ? { kabinet: 'Kabinet Uji', periode_tahun: '' } : { kabinet: 'Kabinet Uji' }, periode: { tahun: YEAR, kabinet: 'Kabinet Uji' } });
      case 'portalGetAdArt': { const d = S.adart[p.dokumen]; return ok(d ? Object.assign({ dokumen: p.dokumen }, d) : { dokumen: p.dokumen, versi: '', updated_at: '', updated_by: '', isi: { pembukaan: '', bab: [], penutup: '' } }); }
      case 'portalSaveAdArt': { if (!per) return err('FORBIDDEN', 'Anda tidak memiliki izin untuk aksi ini'); const cur = S.adart[p.dokumen]; if ((cur ? cur.versi : '') !== p.base_versi) return err('CONFLICT', 'Dokumen sudah diubah oleh pengurus lain.'); const v = 'v' + (S.calls.length); S.adart[p.dokumen] = { versi: v, updated_at: new Date().toISOString(), updated_by: me.email, isi: p.isi }; return ok({ dokumen: p.dokumen, versi: v, updated_at: new Date().toISOString(), updated_by: me.email }); }
      case 'portalGetKalender': return ok({ tahun: YEAR, periode: { tahun: YEAR, kabinet: 'Kabinet Uji' }, items: S.kal.filter((k) => per || k.status === 'DISETUJUI' || k.mine) });
      case 'portalRequestKalender': { const id = 'n' + S.kal.length; S.kal.push({ id, tahun: YEAR, judul: p.data.judul, deskripsi: p.data.deskripsi, departemen: me.departemen, tanggal_mulai: p.data.tanggal_mulai, tanggal_selesai: p.data.tanggal_selesai, status: 'PENGAJUAN', mine: true }); return ok({ id, bentrok: 0 }); }
      case 'portalDecideKalender': { const k = S.kal.find((x) => x.id === p.id); if (p.keputusan === 'TOLAK' && !p.catatan) return err('VALIDATION_ERROR', 'Alasan penolakan wajib diisi'); k.status = p.keputusan === 'SETUJU' ? 'DISETUJUI' : 'DITOLAK'; k.catatan_keputusan = p.catatan; return ok({}); }
      case 'portalSaveKalender': { const id = 'n' + S.kal.length; S.kal.push(Object.assign({ id, tahun: YEAR, status: 'DISETUJUI', mine: false }, p.data)); return ok({ id }); }
      case 'portalListSurat': if (perm === 'PERM3') return err('FORBIDDEN', 'Anda tidak memiliki izin untuk aksi ini'); return ok({ items: S.surat.filter((x) => per || x.mine) });
      case 'portalCreateSurat': { if (perm === 'PERM3') return err('FORBIDDEN', 'x'); S.created = p; S.surat.push({ id: 's' + (S.surat.length + 1), pemohon: me.email, departemen: me.departemen || p.data.departemen, tujuan: p.data.tujuan, kode_tujuan: p.data.kode_tujuan, jenis_surat: p.data.jenis_surat, perihal: p.data.perihal, status: 'PENGAJUAN', nomor_surat: '', nama_file: p.file.filename, catatan_keputusan: '', created_at: new Date().toISOString(), mine: true }); return ok({ id: 'sx' }); }
      case 'portalDecideSurat': { const x = S.surat.find((q) => q.id === p.id); S.decided = p; if (p.keputusan === 'SETUJU') { x.status = 'DISETUJUI'; x.nomor_surat = '002/SU/A/PSDM/HIMATIKA-ITERA/Kabinet Uji/2099'; x.ada_hasil = true; return ok({ nomor_surat: x.nomor_surat }); } x.status = 'DITOLAK'; x.catatan_keputusan = p.catatan; return ok({}); }
      case 'portalApproveAllSurat': { S.approveAllCalls = (S.approveAllCalls || 0) + 1; const pend = S.surat.filter((q) => q.status === 'PENDING_X' || q.status === 'PENGAJUAN' && !(p.lewati || []).includes(q.id)); const batch = pend.slice(0, 2); batch.forEach((q, i) => { q.status = 'DISETUJUI'; q.nomor_surat = '00' + (i + 5) + '/SU'; }); return ok({ disetujui: batch.length, gagal: [], sisa: pend.length - batch.length, nomor: [] }); }
      case 'portalDownloadSurat': return ok({ filename: 'surat.tex', mime_type: 'application/octet-stream', data_base64: Buffer.from('PK-isi').toString('base64') });
      case 'portalListNomor': return ok({ items: S.nomor, format: '{urut}/{jenis}', urut_digit: '3', urut_scope: 'jenis_tahun' });
      case 'portalAddNomor': S.manual = p.data; return ok({ nomor_surat: '007/SU' });
      case 'portalSaveSettings': S.settings = p.values; return ok({ settings: p.values, periode: { tahun: YEAR, kabinet: p.values.kabinet } });
      case 'portalSaveOption': S.option = p.data; return ok({ id: 'x' });
      default: return err('NOT_FOUND', 'Aksi tidak dikenal');
    }
  };
  return S;
}

let passed = 0, failed = 0; const failures = [];
async function T(name, fn) { if (process.env.ONLY && name.indexOf(process.env.ONLY) < 0) return; try { await fn(); passed++; process.stdout.write('.'); } catch (e) { failed++; failures.push(name + ' -> ' + (e && e.message)); process.stdout.write('F'); } }
const assert = (c, m) => { if (!c) throw new Error(m || 'assert gagal'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'eq') + ': dapat ' + JSON.stringify(a) + ', harap ' + JSON.stringify(b)); };
const calls = (S, a) => S.calls.filter((c) => c.action === a);

async function open(browser, o) {
  o = Object.assign({ perm: 'PERM1', dept: '', signedIn: true, viewport: { width: 1360, height: 900 } }, o || {});
  const S = backend(o.perm, o.dept), ctx = await browser.newContext({ viewport: o.viewport, locale: 'id-ID' }), page = await ctx.newPage();
  const errors = [], csp = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { const t = m.text(); if (/Content Security Policy|Refused to/.test(t)) csp.push(t); else if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(t)) errors.push(t); });
  await page.route('**/assets/js/config.js', (r) => { let s = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8').replace("API_URL: ''", "API_URL: '" + API + "'").replace(/FIREBASE: \{[^}]*\}/, FBCFG); r.fulfill({ status: 200, contentType: TYPES['.js'], body: s }); });
  await page.route('https://script.google.com/**', (r) => {
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (r.request().method() !== 'POST') { const a = new URL(r.request().url()).searchParams.get('action'); return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(a === 'getWebsiteConfig' ? ok({ config: { site_name: 'HIMATIKA', primary_color: '#F4C542' }, theme: {}, sections: [] }) : a === 'getNavigation' ? ok([{ id: '1', label: 'Beranda', url: '#beranda', parent_id: '', order: 1 }]) : ok([])) }); }
    r.fulfill({ status: 200, headers: cors, body: JSON.stringify(S.handle(JSON.parse(r.request().postData()))) });
  });
  await page.route('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js', (r) => r.fulfill({ status: 200, contentType: TYPES['.js'], headers: { 'access-control-allow-origin': '*' }, body: 'export function initializeApp(c){return {c};}' }));
  await page.route('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js', (r) => r.fulfill({ status: 200, contentType: TYPES['.js'], headers: { 'access-control-allow-origin': '*' }, body: `
const wrap = (u) => ({ email: u.email, uid: u.uid, getIdToken: async () => 'FBTOKEN.' + u.uid });
export const browserSessionPersistence = { type: 'SESSION' };
export function initializeAuth() { return { authStateReady: async () => {}, get currentUser() { const x = sessionStorage.getItem('fbfake'); return x ? wrap(JSON.parse(x)) : null; } }; }
export async function signInWithEmailAndPassword(auth, email, pw) { if (pw !== ${JSON.stringify(PW)}) { const e = new Error('x'); e.code = 'auth/invalid-credential'; throw e; } const u = { email, uid: 'u-' + email }; sessionStorage.setItem('fbfake', JSON.stringify(u)); return { user: wrap(u) }; }
export async function signOut() { sessionStorage.removeItem('fbfake'); }
` }));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  await page.addInitScript((a) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); if (a.on) { sessionStorage.setItem('fbfake', JSON.stringify({ email: a.email, uid: 'u1' })); sessionStorage.setItem('himatika:portal', JSON.stringify({ t: 'PORTAL.TOKEN', e: Date.now() + 1500000 })); } } }, { on: o.signedIn, email: o.perm.toLowerCase() + '@itera.ac.id' });
  return { ctx, page, S, errors, csp, base };
}
const R1 = (page) => page.waitForSelector('body[data-ready="1"]', { timeout: 10000 });
const shot = async (page, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); } };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  const clean = (x, n) => { assert(!x.errors.length, 'galat konsol: ' + x.errors.join(' | ')); assert(!x.csp.length, 'CSP: ' + x.csp.join(' | ')); };

  await T('beranda publik memiliki tombol Login ke portal (desktop & mobile)', async () => {
    for (const vp of [{ width: 1360, height: 900 }, { width: 390, height: 800 }]) {
      const x = await open(browser, { signedIn: false, viewport: vp });
      await x.page.goto(x.base + 'index.html'); await x.page.waitForSelector('.nav__login', { state: 'attached' });
      eq(await x.page.getAttribute('.nav__login', 'href'), 'portal/index.html');
      if (vp.width < 500) { await x.page.click('.nav__toggle'); }
      await x.page.waitForSelector('.nav__login', { state: 'visible' });
      if (vp.width > 500) await shot(x.page, 'portal-0-nav');
      await x.page.click('.nav__login'); await x.page.waitForURL('**/portal/index.html'); await x.ctx.close();
    }
    const y = await open(browser, { signedIn: false }); await y.page.goto(y.base + 'pages/news.html'); await y.page.waitForSelector('.nav__login', { state: 'attached' });
    eq(await y.page.getAttribute('.nav__login', 'href'), '../portal/index.html'); await y.ctx.close();
  });

  await T('login portal: sandi salah ditolak; benar menuju beranda; aksi portalCreateSession dipakai', async () => {
    const x = await open(browser, { signedIn: false }); await x.page.goto(x.base + 'portal/index.html'); await x.page.waitForSelector('body[data-ready="1"]');
    await x.page.fill('#email', 'perm1@itera.ac.id'); await x.page.fill('#password', 'salah'); await x.page.click('#login-btn');
    await x.page.waitForSelector('.alert--error:not([hidden])'); eq(calls(x.S, 'portalCreateSession').length, 0);
    await x.page.fill('#password', PW); await x.page.click('#login-btn'); await x.page.waitForURL('**/portal/home.html'); await R1(x.page);
    eq(calls(x.S, 'portalCreateSession').length, 1); assert(calls(x.S, 'createSession').length === 0, 'tidak boleh memakai createSession admin');
    assert(!JSON.stringify(x.S.calls).includes(PW), 'kata sandi bocor ke backend'); clean(x); await x.ctx.close();
  });

  await T('tanpa sesi: halaman portal mengarahkan ke login', async () => {
    const x = await open(browser, { signedIn: false }); await x.page.goto(x.base + 'portal/adart.html'); await x.page.waitForURL('**/portal/index.html'); await x.ctx.close();
  });

  await T('beranda: kartu per level; Kas = Segera hadir; Buat Surat tersedia; Pengaturan hanya PERM1', async () => {
    const a = await open(browser, { perm: 'PERM1' }); await a.page.goto(a.base + 'portal/home.html'); await R1(a.page);
    eq(await a.page.locator('.fcard--soon').count(), 1); assert((await a.page.textContent('.cards')).includes('Pengaturan Portal'));
    await shot(a.page, 'portal-1-home'); clean(a); await a.ctx.close();
    const c = await open(browser, { perm: 'PERM3' }); await c.page.goto(c.base + 'portal/home.html'); await R1(c.page);
    assert(!(await c.page.textContent('.cards')).includes('Pengaturan Portal')); assert(!(await c.page.textContent('.side')).includes('Pengaturan')); await c.ctx.close();
  });

  await T('PERM3 tidak dapat membuka Pengaturan (akses ditolak di UI)', async () => {
    const c = await open(browser, { perm: 'PERM3' }); await c.page.goto(c.base + 'portal/pengaturan.html'); await c.page.waitForSelector('body[data-ready="denied"]'); eq(calls(c.S, 'portalGetOptions').length, 0); await c.ctx.close();
  });

  await T('AD/ART: pembaca menomori otomatis, teks HTML tidak dieksekusi, PERM3 tanpa tombol ubah', async () => {
    const c = await open(browser, { perm: 'PERM3' }); await c.page.goto(c.base + 'portal/adart.html'); await R1(c.page);
    const t = await c.page.textContent('.law');
    assert(t.includes('BAB I') && t.includes('Pasal 1') && t.includes('Pasal 2') && t.includes('(1)') && t.includes('(2)') && t.includes('a.') && t.includes('b.'), 'penomoran: ' + t.slice(0, 300));
    assert(t.includes('<b>x</b>'), 'HTML harus tampil sebagai teks'); eq(await c.page.locator('.law b').count(), 0);
    eq(await c.page.locator('button:has-text("Ubah AD")').count(), 0); await shot(c.page, 'portal-2-adart-reader'); clean(c);
    await c.page.click('.tab:has-text("ART")'); await c.page.waitForSelector('.empty'); await c.ctx.close();
  });

  await T('AD/ART: PERM1 mengedit dengan blok, menambah bab/pasal/ayat/poin, menyimpan dengan versi dasar', async () => {
    const x = await open(browser, { perm: 'PERM1' }); await x.page.goto(x.base + 'portal/adart.html'); await R1(x.page);
    await x.page.click('button:has-text("Ubah AD")'); await x.page.waitForSelector('.ed');
    await x.page.click('.ed > button:has-text("+ Bab")'); await x.page.waitForSelector('.blk--bab >> nth=1');
    await x.page.fill('.blk--bab >> nth=1 >> input >> nth=0', 'Keanggotaan');
    await x.page.click('.blk--bab >> nth=1 >> button:has-text("+ Pasal")'); await x.page.fill('.blk--bab >> nth=1 >> .blk--ayat textarea', 'Anggota adalah mahasiswa Matematika.');
    await x.page.click('.blk--bab >> nth=1 >> button:has-text("+ Poin")'); await x.page.fill('.blk--bab >> nth=1 >> .blk--poin input', 'Aktif mengikuti kegiatan');
    await shot(x.page, 'portal-3-adart-editor');
    await x.page.click('.savebar button:has-text("Simpan")'); await x.page.waitForSelector('.law');
    const sv = calls(x.S, 'portalSaveAdArt')[0].payload; eq(sv.base_versi, 'v1'); eq(sv.isi.bab.length, 2); eq(sv.isi.bab[1].pasal[0].ayat[0].poin, ['Aktif mengikuti kegiatan']);
    assert((await x.page.textContent('.law')).includes('Pasal 3'), 'pasal baru bernomor 3'); clean(x); await x.ctx.close();
  });

  await T('AD/ART: konflik versi ditampilkan sebagai pesan (data tidak hilang dari editor)', async () => {
    const x = await open(browser, { perm: 'PERM1' }); await x.page.goto(x.base + 'portal/adart.html'); await R1(x.page);
    await x.page.click('button:has-text("Ubah AD")'); await x.S.adart.AD.versi === 'v1' && (x.S.adart.AD.versi = 'v-lain');
    await x.page.click('.savebar button:has-text("Simpan")'); await x.page.waitForSelector('.toast--error'); assert((await x.page.textContent('.toast--error')).includes('diubah'));
    assert(await x.page.locator('.ed').count() === 1, 'editor tetap terbuka'); await x.ctx.close();
  });

  await T('Kalender: 12 bulan pada tahun periode, hari disetujui ditandai; PERM3 tidak melihat pengajuan', async () => {
    const c = await open(browser, { perm: 'PERM3' }); await c.page.goto(c.base + 'portal/kalender.html'); await R1(c.page);
    eq(await c.page.locator('.month').count(), 12); eq(await c.page.locator('.cal__d--ok').count(), 2); eq(await c.page.locator('.cal__d--pend').count(), 0);
    eq(await c.page.locator('.ag').count(), 1); eq(await c.page.locator('button:has-text("Ajukan"), button:has-text("Tambah")').count(), 0);
    assert((await c.page.textContent('h2')).includes('Periode ' + YEAR)); await shot(c.page, 'portal-4-kalender-perm3'); clean(c); await c.ctx.close();
  });

  await T('Kalender: PERM2 mengajukan tanggal (departemen dari server, bukan dari form)', async () => {
    const x = await open(browser, { perm: 'PERM2', dept: 'PSDM' }); await x.page.goto(x.base + 'portal/kalender.html'); await R1(x.page);
    await x.page.click('button:has-text("+ Ajukan tanggal")'); await x.page.waitForSelector('dialog[open]');
    assert(!(await x.page.locator('dialog [data-field="departemen"]').count()), 'PERM2 tidak memilih departemen');
    await x.page.fill('dialog [data-field="judul"] input', 'Workshop Python'); await x.page.fill('dialog [data-field="tanggal_mulai"] input', YEAR + '-06-01'); await x.page.fill('dialog [data-field="tanggal_selesai"] input', YEAR + '-06-02');
    await x.page.click('dialog button:has-text("Kirim pengajuan")'); await x.page.waitForSelector('.toast--success');
    const r = calls(x.S, 'portalRequestKalender')[0].payload.data; eq(r.judul, 'Workshop Python'); assert(!('departemen' in r));
    await x.page.waitForSelector('.cal__d--pend'); await shot(x.page, 'portal-5-kalender-perm2'); clean(x); await x.ctx.close();
  });

  await T('Kalender: PERM1 menyetujui & menolak (alasan wajib) dan menambah agenda langsung', async () => {
    const x = await open(browser, { perm: 'PERM1' }); await x.page.goto(x.base + 'portal/kalender.html'); await R1(x.page); await shot(x.page, 'portal-6-kalender-perm1');
    await x.page.click('.ag:has-text("Pelatihan") button:has-text("Tolak")'); await x.page.click('dialog button:has-text("Tolak") >> nth=-1');
    await x.page.waitForSelector('.toast--error'); eq(calls(x.S, 'portalDecideKalender')[0].payload.keputusan, 'TOLAK');
    await x.page.fill('dialog textarea', 'Bentrok jadwal ujian'); await x.page.click('dialog button:has-text("Tolak") >> nth=-1'); await x.page.waitForSelector('.toast--success');
    await x.page.click('button:has-text("+ Tambah agenda")'); await x.page.fill('dialog [data-field="judul"] input', 'Rapat Kerja'); await x.page.fill('dialog [data-field="tanggal_mulai"] input', YEAR + '-08-17'); await x.page.fill('dialog [data-field="tanggal_selesai"] input', YEAR + '-08-17');
    await x.page.click('dialog button:has-text("Simpan")'); await x.page.waitForSelector('.ag:has-text("Rapat Kerja")'); clean(x); await x.ctx.close();
  });

  await T('Pengaturan (PERM1): simpan kabinet & opsi', async () => {
    const x = await open(browser, { perm: 'PERM1' }); await x.page.goto(x.base + 'portal/pengaturan.html'); await R1(x.page);
    await x.page.fill('[data-field="kabinet"] input', 'Kabinet Baru'); await x.page.click('button:has-text("Simpan pengaturan")'); await x.page.waitForSelector('.toast--success');
    eq(calls(x.S, 'portalSaveSettings')[0].payload.values.kabinet, 'Kabinet Baru');
    await x.page.click('section:has(h3:has-text("Departemen")) button:has-text("+ Tambah")'); await x.page.fill('dialog [data-field="value"] input', 'PSDM2'); await x.page.fill('dialog [data-field="label"] input', 'Dept Baru');
    await x.page.click('dialog button:has-text("Simpan")'); await x.page.waitForSelector('.toast--success >> nth=-1'); eq(x.S.option.value, 'PSDM2'); await shot(x.page, 'portal-7-pengaturan'); clean(x); await x.ctx.close();
  });


  await T('Nomor Surat: PERM2 mengajukan dengan unggah docx; tidak ada tombol Setujui; departemen tidak dikirim', async () => {
    const x = await open(browser, { perm: 'PERM2', dept: 'PSDM' }); await x.page.goto(x.base + 'portal/surat.html'); await R1(x.page);
    eq(await x.page.locator('button:has-text("Setujui")').count(), 0); eq(await x.page.locator('button:has-text("Database Nomor")').count(), 0); assert(!/\b(null|undefined)\b/.test(await x.page.textContent('body')), 'teks null/undefined tampil');
    await x.page.click('button:has-text("+ Ajukan nomor surat")'); await x.page.waitForSelector('dialog[open]');
    await x.page.click('dialog button:has-text("Kirim pengajuan")'); await x.page.waitForSelector('.toast--error'); eq(calls(x.S, 'portalCreateSurat').length, 0);
    await x.page.setInputFiles('#surat-file', { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }); await x.page.click('dialog button:has-text("Kirim pengajuan")'); eq(calls(x.S, 'portalCreateSurat').length, 0);
    await x.page.setInputFiles('#surat-file', { name: 'undangan.tex', mimeType: 'application/octet-stream', buffer: Buffer.from('PK-fake-docx') });
    await x.page.fill('dialog [data-field="tujuan"] input', 'Ketua Prodi'); await x.page.fill('dialog [data-field="perihal"] input', 'Permohonan Pemateri');
    await x.page.selectOption('dialog [data-field="jenis_surat"] select', 'SU'); await x.page.selectOption('dialog [data-field="kode_tujuan"] select', 'A');
    await x.page.click('dialog button:has-text("Kirim pengajuan")'); await x.page.waitForSelector('.ag:has-text("Permohonan Pemateri")');
    const c = calls(x.S, 'portalCreateSurat')[0].payload; eq(c.file.filename, 'undangan.tex'); eq(Buffer.from(c.file.data_base64, 'base64').toString(), 'PK-fake-docx'); assert(!('departemen' in c.data)); eq(c.data.kode_tujuan, 'A');
    await shot(x.page, 'portal-9-surat-perm2'); clean(x); await x.ctx.close();
  });

  await T('Nomor Surat: PERM1 menyetujui (nomor tampil), menolak dengan alasan, unduh, database & catat manual', async () => {
    const x = await open(browser, { perm: 'PERM1' }); await x.page.goto(x.base + 'portal/surat.html'); await R1(x.page);
    await x.page.click('.ag:has-text("Undangan Rapat") button:has-text("Setujui")'); await x.page.fill('dialog [data-field="urut"] input', '2'); await x.page.click('dialog button:has-text("Setujui") >> nth=-1');
    await x.page.waitForSelector('.toast--success:has-text("002/SU/A/PSDM")'); eq(calls(x.S, 'portalDecideSurat')[0].payload.urut, 2); await x.page.waitForSelector('.nomor');
    const [dl] = await Promise.all([x.page.waitForEvent('download'), x.page.click('button:has-text("Unduh .tex bernomor")')]); eq(dl.suggestedFilename(), 'surat.tex');
    await x.page.click('button:has-text("Database Nomor")'); await x.page.waitForSelector('code:has-text("001/SU/A/PSDM")'); await shot(x.page, 'portal-10-surat-db');
    await x.page.click('button:has-text("+ Catat nomor manual")'); await x.page.fill('dialog [data-field="urut"] input', '7'); await x.page.click('dialog button:has-text("Simpan")'); await x.page.waitForSelector('.toast--success');
    eq(x.S.manual.urut, 7); eq(x.S.manual.tahun, new Date().getFullYear()); clean(x); await x.ctx.close();
  });

  await T('Nomor Surat: slider jumlah nomor (maks 150) terkirim; badge & rentang tampil', async () => {
    const x = await open(browser, { perm: 'PERM2', dept: 'PSDM' }); await x.page.goto(x.base + 'portal/surat.html'); await R1(x.page);
    await x.page.click('button:has-text("+ Ajukan nomor surat")'); await x.page.waitForSelector('dialog[open]');
    eq(await x.page.getAttribute('#surat-jumlah', 'max'), '150'); eq(await x.page.getAttribute('#surat-jumlah', 'min'), '1');
    await x.page.setInputFiles('#surat-file', { name: 'sert.tex', mimeType: 'application/octet-stream', buffer: Buffer.from('PK-x') });
    await x.page.fill('dialog [data-field="tujuan"] input', 'Peserta'); await x.page.fill('dialog [data-field="perihal"] input', 'Sertifikat');
    await x.page.$eval('#surat-jumlah', (el) => { el.value = '150'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    eq(await x.page.textContent('.slider__out'), '150'); await shot(x.page, 'portal-11-surat-slider');
    await x.page.click('dialog button:has-text("Kirim pengajuan")'); await x.page.waitForSelector('.toast--success');
    eq(calls(x.S, 'portalCreateSurat')[0].payload.data.jumlah, 150); clean(x); await x.ctx.close();
  });

  await T('Nomor Surat: "Setujui Semua" mengulang per kelompok sampai sisa 0', async () => {
    const x = await open(browser, { perm: 'PERM1' }); x.S.surat = []; for (let i = 0; i < 5; i++) x.S.surat.push({ id: 'q' + i, pemohon: 'a@itera.ac.id', departemen: 'PSDM', tujuan: 't', kode_tujuan: 'A', jenis_surat: 'SU', perihal: 'Surat ' + i, status: 'PENGAJUAN', nomor_surat: '', nama_file: 'a.docx', catatan_keputusan: '', created_at: new Date().toISOString(), mine: false, jumlah: 1 });
    await x.page.goto(x.base + 'portal/surat.html'); await R1(x.page);
    await x.page.click('#surat-approve-all'); await x.page.waitForSelector('dialog[open]'); await x.page.click('dialog button:has-text("Setujui semua")');
    await x.page.waitForSelector('.toast--success:has-text("5 pengajuan disetujui")'); eq(x.S.approveAllCalls, 3);
    eq(await x.page.locator('#surat-approve-all').count(), 0); clean(x); await x.ctx.close();
  });

  await T('Buat Surat: 14 jenis, semua PERM; pratinjau hidup; .tex & PDF terunduh', async () => {
    const x = await open(browser, { perm: 'PERM3' }); await x.page.goto(x.base + 'portal/buat-surat.html'); await R1(x.page);
    eq(await x.page.locator('#surat-jenis option').count(), 14);
    eq(await x.page.locator('.side__link:has-text("Buat Surat")').count(), 1);
    await x.page.fill('input[aria-label="Isi baris 1"]', 'Rapat Evaluasi Kabinet'); await x.page.waitForSelector('.paper:has-text("Rapat Evaluasi Kabinet")');
    ok((await x.page.textContent('.paper')).includes('{{NOMOR SURAT}}'), 'penanda nomor tampil');
    ok(await x.page.locator('.paper__stripe i').count() === 3 && await x.page.locator('.sx-kop img').count() === 2);
    await shot(x.page, 'portal-12-buat-surat');
    const [dl] = await Promise.all([x.page.waitForEvent('download'), x.page.click('#btn-tex')]);
    const tex = fs.readFileSync(await dl.path(), 'utf8'); ok(/\\documentclass\{himatika-surat\}/.test(tex) && tex.includes('{{NOMOR SURAT}}') && tex.includes('Rapat Evaluasi Kabinet'), tex.slice(0, 200));
    ok(/\.tex$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    await x.page.reload(); await R1(x.page); await x.page.waitForSelector('.paper:has-text("Rapat Evaluasi Kabinet")');   // draf tersimpan
    clean(x); await x.ctx.close();
  });

  await T('Buat Surat: Surat Keputusan butir tak terbatas; PDF A4 tanpa menu', async () => {
    const x = await open(browser, { perm: 'PERM1' }); await x.page.goto(x.base + 'portal/buat-surat.html?jenis=sk'); await R1(x.page);
    await x.page.getByLabel('Menimbang', { exact: true }).fill(Array.from({ length: 30 }, (_, i) => 'bahwa butir ke-' + (i + 1)).join('\n'));
    await x.page.waitForSelector('.sx-butir__o li:nth-child(30)');
    await x.page.getByLabel('Memutuskan — Menetapkan').fill(Array.from({ length: 17 }, (_, i) => 'Diktum nomor ' + (i + 1)).join('\n'));
    await x.page.waitForFunction(() => document.querySelectorAll('.sx-butir__l').length >= 19);
    const labels = await x.page.$$eval('.sx-butir__l strong', (e) => e.map((n) => n.textContent)); eq(labels[0], 'KESATU'); eq(labels[16], 'KE-17');
    await x.page.emulateMedia({ media: 'print' }); ok(!(await x.page.isVisible('.side')), 'menu tersembunyi saat cetak');
    const pdf = await x.page.pdf({ preferCSSPageSize: true, printBackground: true }); ok(pdf.slice(0, 4).toString() === '%PDF');
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; ok(pages >= 2 && pages <= 6, 'halaman: ' + pages);
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'buat-surat-sk.pdf'), pdf);
    clean(x); await x.ctx.close();
  });

  await T('Nomor Surat: PERM3 tidak punya menu/kartu/halaman; PERM2 punya kartu', async () => {
    const c = await open(browser, { perm: 'PERM3' }); await c.page.goto(c.base + 'portal/home.html'); await R1(c.page); assert(!(await c.page.textContent('.cards')).includes('Order Nomor Surat') || (await c.page.locator('.fcard--soon').count()) === 2);
    assert(!(await c.page.textContent('.side')).includes('Nomor Surat')); await c.page.goto(c.base + 'portal/surat.html'); await c.page.waitForSelector('body[data-ready="denied"]'); eq(calls(c.S, 'portalListSurat').length, 0); await c.ctx.close();
    const b = await open(browser, { perm: 'PERM2', dept: 'PSDM' }); await b.page.goto(b.base + 'portal/home.html'); await R1(b.page); assert(await b.page.locator('a.fcard:has-text("Order Nomor Surat")').count() === 1); await b.ctx.close();
  });

  await T('Pengaturan: format nomor surat tersimpan & contoh tampil', async () => {
    const x = await open(browser, { perm: 'PERM1' }); await x.page.goto(x.base + 'portal/pengaturan.html'); await R1(x.page);
    await x.page.fill('[data-field="format_nomor"] input', '{urut}/{jenis}/{tahun}'); await x.page.waitForFunction(() => document.body.textContent.includes('Contoh: 001/SU/'));
    await x.page.click('button:has-text("Simpan pengaturan")'); await x.page.waitForSelector('.toast--success'); eq(calls(x.S, 'portalSaveSettings')[0].payload.values.format_nomor, '{urut}/{jenis}/{tahun}'); clean(x); await x.ctx.close();
  });

  await T('Keluar: sesi portal dicabut dan kembali ke login', async () => {
    const x = await open(browser, { perm: 'PERM2', dept: 'PSDM' }); await x.page.goto(x.base + 'portal/home.html'); await R1(x.page);
    await x.page.click('button:has-text("Keluar")'); await x.page.waitForURL('**/portal/index.html'); eq(calls(x.S, 'portalLogout').length, 1);
    eq(await x.page.evaluate(() => sessionStorage.getItem('himatika:portal')), null); await x.ctx.close();
  });

  await T('layar ponsel: tidak ada scroll horizontal di kalender & AD/ART', async () => {
    for (const pg of ['kalender', 'adart', 'home', 'surat']) {
      const x = await open(browser, { perm: 'PERM1', viewport: { width: 375, height: 800 } }); await x.page.goto(x.base + 'portal/' + pg + '.html'); await R1(x.page);
      const w = await x.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(w[0] <= w[1] + 1, pg + ' meluap: ' + w); if (pg === 'kalender') await shot(x.page, 'portal-8-mobile'); await x.ctx.close();
    }
  });

  await browser.close(); server.close();
  console.log('\nLulus: ' + passed + '  Gagal: ' + failed); failures.forEach((f) => console.log('  GAGAL: ' + f));
  process.exit(failed ? 1 : 0);
})();
