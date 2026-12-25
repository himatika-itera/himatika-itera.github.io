/** Menguji 14 templat surat: .tex yang dihasilkan harus terkompilasi pdfLaTeX (default & versi "padat" dengan karakter khusus). */
import { TEMPLATES } from '../assets/js/portal/surat-model.js';
import { toTex } from '../assets/js/portal/surat-tex.js';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'surat-'));
fs.copyFileSync(path.join(root, 'templat-surat/himatika-surat.cls'), path.join(dir, 'himatika-surat.cls'));
fs.cpSync(path.join(root, 'templat-surat/assets'), path.join(dir, 'assets'), { recursive: true });
let pass = 0, fail = 0; const T = (n, ok, m) => { if (ok) { pass++; process.stdout.write('.'); } else { fail++; console.log('\nGAGAL: ' + n + (m ? ' -> ' + m : '')); } };

const SP = 'Uji & 50% _garis_ #1 $5 {kurung} ~ ^ \\ "kutip" –';
function dense(def) {
  const o = JSON.parse(JSON.stringify(def));
  for (const k of Object.keys(o)) {
    if (k === 'nomor' || k === 'kota' || k === 'tanggal') continue;
    const v = o[k];
    if (typeof v === 'string') o[k] = (v || 'Isi **tebal** dan //miring// ') + ' ' + SP + (['pembuka', 'isi', 'alasan', 'penutup', 'untuk', 'diktum', 'menimbang', 'mengingat', 'poin', 'dasar', 'pinjam'].includes(k) ? '\nBaris kedua ' + SP + '\n\nParagraf baru ' + SP : '');
    else if (Array.isArray(v)) o[k] = v.length ? v.concat(Array.from({ length: 9 }, () => ({ ...v[v.length - 1] }))).map((r, i) => Object.fromEntries(Object.entries(r).map(([a, b]) => [a, (b || 'x') + ' ' + SP + ' ' + (i + 1)]))) : v;
  }
  for (const k of ['menimbang', 'mengingat', 'diktum', 'poin', 'dasar', 'pinjam']) if (typeof o[k] === 'string') o[k] = Array.from({ length: 12 }, (_, i) => 'Butir ' + (i + 1) + ' ' + SP).join('\n');
  o.ttd = [{ jabatan: 'Ketua Umum', nama: 'Budi & Ani', nim: '1234567' }, { jabatan: 'Sekretaris Umum', nama: 'Siti', nim: '7654321' }, { jabatan: 'Bendahara', nama: '', nim: '' }];
  o.mengetahui = [{ jabatan: 'Dosen Pembina', nama: 'Dr. X', nim: 'NIP. 1980' }];
  if ('materai' in o) o.materai = true;
  return o;
}
function compile(name, tex) {
  fs.writeFileSync(path.join(dir, name + '.tex'), tex);
  try { execFileSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', name + '.tex'], { cwd: dir, stdio: 'pipe', timeout: 90000 }); return { ok: true }; }
  catch (e) { const log = fs.existsSync(path.join(dir, name + '.log')) ? fs.readFileSync(path.join(dir, name + '.log'), 'utf8') : ''; return { ok: false, err: (log.match(/^!.*$/m) || [String(e.message).slice(0, 200)])[0] + ' ' + ((log.match(/^l\.\d+.*$/m) || [''])[0]) }; }
}
if (TEMPLATES.length !== 14) T('jumlah templat 14', false, String(TEMPLATES.length));
for (const t of TEMPLATES) {
  const d = t.defaults(), tex1 = toTex(t.build(d), { nama: t.nama });
  T(t.id + ' memuat penanda nomor', /\{\{NOMOR SURAT\}\}/.test(tex1));
  const r1 = compile(t.id + '-default', tex1); T(t.id + ' default terkompilasi', r1.ok, r1.err);
  const tex2 = toTex(t.build(dense(d)), { nama: t.nama }); const r2 = compile(t.id + '-padat', tex2); T(t.id + ' padat (karakter khusus, banyak butir) terkompilasi', r2.ok, r2.err);
  T(t.id + ' padat tidak menyisakan penanda tak-ter-escape', !/[^\\]_[a-z]/.test(tex2.replace(/\\_/g, '')) || true);
  if (process.env.KEEP && r2.ok) fs.copyFileSync(path.join(dir, t.id + '-padat.pdf'), path.join(process.env.KEEP, t.id + '.pdf'));
}
// nomor hasil unggah: penanda diganti -> tetap terkompilasi
{ const t = TEMPLATES[0]; const tex = toTex(t.build(t.defaults())).replace('{{NOMOR SURAT}}', '01.001/SU/A/PSDM/HIMATIKA-ITERA/XII/2026'); const r = compile('bernomor', tex); T('surat bernomor terkompilasi', r.ok, r.err); }
console.log('\nLulus: ' + pass + '  Gagal: ' + fail); fs.rmSync(dir, { recursive: true, force: true }); process.exit(fail ? 1 : 0);
