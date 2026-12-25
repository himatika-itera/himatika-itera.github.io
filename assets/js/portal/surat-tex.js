/** portal/surat-tex.js — mengubah blocks (surat-model.js) menjadi berkas .tex (kelas himatika-surat). Murni fungsi, tanpa DOM. */

const MARKER_RE = /(\{\{\s*NOMOR\s+SURAT\s*\}\})/i;

/** Escape karakter khusus LaTeX; penanda {{NOMOR SURAT}} dibiarkan agar dapat diganti di menu Nomor Surat. */
export function texEsc(s) {
  return String(s == null ? '' : s).split(MARKER_RE).map((part, i) => (i % 2 ? '{{NOMOR SURAT}}' : part
    .replace(/[\\&%$#_{}~^]/g, (c) => (c === '\\' ? '\\textbackslash{}' : c === '~' ? '\\textasciitilde{}' : c === '^' ? '\\textasciicircum{}' : '\\' + c))
    .replace(/\u00a0/g, '~'))).join('');
}
/** Teks sebaris: **tebal**, //miring//; baris baru tunggal -> \\ */
export function inline(s) {
  return texEsc(s).replace(/\*\*(.+?)\*\*/g, '\\textbf{$1}').replace(/\/\/(.+?)\/\//g, '\\textit{$1}').replace(/\n/g, '\\\\\n');
}
const sigId = (x) => (/^\d+$/.test(x) ? 'NIM. ' + x : x);
const NAMA_KOSONG = '\\phantom{M}\\ldots\\ldots\\ldots\\ldots\\ldots\\ldots';
const kolTex = (jabTex, s, cmd) => '\\' + cmd + '{' + jabTex + '}{' + (s.nama ? inline(s.nama) : NAMA_KOSONG) + '}{' + inline(sigId(s.nim)) + '}';
const kol = (s, cmd) => (s ? kolTex(inline(s.jabatan) + (s.jabatan ? ',' : ''), s, cmd) : '');

function block(b) {
  switch (b.t) {
    case 'identitas':
      return '\\nomorsurat{' + inline(b.nomor) + '}\n\\lampiran{' + inline(b.lampiran) + '}\n\\hal{' + inline(b.hal) + '}\n\\kotasurat{' + inline(b.kota) + '}\n\\tanggalsurat{' + inline(b.tanggal) + '}\n\\identitassurat\n';
    case 'kepada': return '\\begin{kepada}\n' + b.lines.map(inline).join('\\\\\n') + '\n\\end{kepada}\n';
    case 'judul': return '\\judulsurat{' + inline(b.text) + '}\n';
    case 'subjudul': return '\\subjudul{' + inline(b.text) + '}\n';
    case 'nomorjudul': return '\\nomorjudul{' + inline(b.text) + '}\n';
    case 'p': return inline(b.text) + '\n';
    case 'kv': return '\\begin{daftarkv}' + (b.indent ? '[1cm]' : '') + '\n' + b.rows.map((r) => '\\kv{' + inline(r[0]) + '}{' + inline(r[1]) + '}').join('\n') + '\n\\end{daftarkv}\n';
    case 'ol': return '\\begin{enumerate}[label=' + (b.style === 'a' ? '\\alph*.' : '\\arabic*.') + ',leftmargin=1.2cm,itemsep=2pt,topsep=2pt,parsep=0pt]\n' + b.items.map((x) => '\\item ' + inline(x)).join('\n') + '\n\\end{enumerate}\n';
    case 'butir': return '\\begin{butir}{' + inline(b.label) + '}\n' + b.items.map((x) => '\\bt{' + inline(x) + '}').join('\n') + '\n\\end{butir}\n';
    case 'diktum': return '\\diktum{' + inline(b.label) + '}{' + inline(b.text) + '}\n';
    case 'tabel': {
      const spec = '|c|' + b.cols.map((c) => (c.narrow ? 'c|' : 'X|')).join('');
      const head = ['\\textbf{No}'].concat(b.cols.map((c) => '\\textbf{' + inline(c.h) + '}')).join(' & ') + '\\\\\\hline\n';
      return '\\tabelsurat{' + spec + '}{' + head + b.rows.map((r, i) => [String(i + 1)].concat(r.map(inline)).join(' & ') + '\\\\\\hline').join('\n') + '}\n';
    }
    case 'tglttd': return '\\tglttd{' + inline(b.text) + '}\n';
    case 'ttd': {
      const cmd = b.materai ? 'ttdkolm' : 'ttdkolx';
      const s = b.signers; let out = '';
      if (s.length === 1) out += '\\baristtdsatu{' + kol(s[0], cmd) + '}\n';
      else for (let i = 0; i < s.length; i += 2) out += s[i + 1] ? '\\baristtd{' + kol(s[i], cmd) + '}{' + kol(s[i + 1], cmd) + '}\n' : '\\baristtd{' + kol(s[i], cmd) + '}{}\n';
      if (b.mengetahui) out += '\\baristtdtengah{' + kolTex('Mengetahui,' + (b.mengetahui.jabatan ? '\\\\ ' + inline(b.mengetahui.jabatan) + ',' : ''), b.mengetahui, 'ttdkolx') + '}\n';
      return out;
    }
    case 'pagebreak': return '\\clearpage\n';
    default: return '';
  }
}

/** Membuat berkas .tex lengkap. */
export function toTex(blocks, meta) {
  const m = meta || {};
  return '%% ' + (m.nama || 'Surat HIMATIKA') + ' — dibuat dari menu Buat Surat, Portal HIMATIKA ITERA.\n'
    + '%% Kompilasi: Overleaf (pdfLaTeX) bersama himatika-surat.cls dan folder assets/ (lihat templat-surat/README.md).\n'
    + '%% Penanda {{NOMOR SURAT}} diganti otomatis di menu Nomor Surat.\n'
    + '\\documentclass{himatika-surat}\n\n\\begin{document}\n\\kopsurat\n\n'
    + blocks.map(block).join('\n') + '\n\\end{document}\n';
}
