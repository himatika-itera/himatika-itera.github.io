/** portal/surat-html.js — merender blocks (surat-model.js) menjadi pratinjau HTML yang sama bentuknya dengan hasil LaTeX; dipakai juga untuk PDF (cetak). */
import { h } from '../components.js';

const MARKER_RE = /(\{\{\s*NOMOR\s+SURAT\s*\}\})/i;
const sigId = (x) => (/^\d+$/.test(x) ? 'NIM. ' + x : x);

/** Teks sebaris -> node: **tebal**, //miring//, baris baru -> <br>, penanda nomor disorot. */
export function inlineNodes(s) {
  const out = [];
  String(s == null ? '' : s).split(/(\*\*.+?\*\*|\/\/.+?\/\/)/).forEach((part) => {
    if (!part) return;
    let tag = null, txt = part;
    if (/^\*\*.+\*\*$/.test(part)) { tag = 'strong'; txt = part.slice(2, -2); } else if (/^\/\/.+\/\/$/.test(part)) { tag = 'em'; txt = part.slice(2, -2); }
    const kids = [];
    txt.split('\n').forEach((line, i) => {
      if (i) kids.push(h('br'));
      line.split(MARKER_RE).forEach((seg, j) => { if (seg) kids.push(j % 2 ? h('span', { class: 'marker', text: seg }) : document.createTextNode(seg)); });
    });
    if (tag) out.push(h(tag, null, kids)); else out.push(...kids);
  });
  return out;
}
const t = (s) => inlineNodes(s);

function ttdCol(s, materai, jabatanOverride) {
  return h('div', { class: 'ttd__col' },
    h('div', { class: 'ttd__jab' }, jabatanOverride ? jabatanOverride : t(s.jabatan ? s.jabatan + ',' : '')),
    materai ? h('div', { class: 'ttd__materai' }, h('span', null, 'Meterai', h('br'), 'Rp10.000')) : h('div', { class: 'ttd__gap' }),
    h('div', { class: 'ttd__nama' }, s.nama ? t(s.nama) : h('span', { class: 'ttd__kosong', text: '…………………………' })),
    s.nim ? h('div', { class: 'ttd__nim' }, t(sigId(s.nim))) : null);
}

function node(b) {
  switch (b.t) {
    case 'identitas':
      return h('div', { class: 'sx-id' }, h('table', { class: 'sx-kv0' }, h('tbody', null,
        h('tr', null, h('td', { text: 'Nomor' }), h('td', { text: ':' }), h('td', null, t(b.nomor))),
        h('tr', null, h('td', { text: 'Lampiran' }), h('td', { text: ':' }), h('td', null, t(b.lampiran))),
        h('tr', null, h('td', { text: 'Hal' }), h('td', { text: ':' }), h('td', null, h('strong', null, t(b.hal)))))),
      h('div', { class: 'sx-right' }, t(b.kota + ', ' + b.tanggal)));
    case 'kepada': return h('div', { class: 'sx-kepada' }, h('div', { text: 'Kepada Yth.' }), h('strong', null, b.lines.map((l, i) => [i ? h('br') : null, ...t(l)]).flat().filter(Boolean)));
    case 'judul': return h('div', { class: 'sx-judul' }, t(b.text));
    case 'subjudul': return h('div', { class: 'sx-sub' }, t(b.text));
    case 'nomorjudul': return h('div', { class: 'sx-sub' }, 'NOMOR : ', t(b.text));
    case 'p': return h('p', null, t(b.text));
    case 'kv': return h('table', { class: 'sx-kv' + (b.indent ? ' is-indent' : '') }, h('tbody', null, b.rows.map((r) => h('tr', null, h('td', null, t(r[0])), h('td', { text: ':' }), h('td', null, t(r[1]))))));
    case 'ol': return h('ol', { class: 'sx-ol' }, b.items.map((x) => h('li', null, t(x))));
    case 'butir': return h('div', { class: 'sx-butir' }, h('div', { class: 'sx-butir__l', text: b.label }), h('div', { class: 'sx-butir__c', text: ':' }),
      h('ol', { class: 'sx-butir__o' }, b.items.map((x) => h('li', null, t(x)))));
    case 'diktum': return h('div', { class: 'sx-butir' }, h('div', { class: 'sx-butir__l' }, h('strong', { text: b.label })), h('div', { class: 'sx-butir__c', text: ':' }), h('div', { class: 'sx-butir__t' }, t(b.text)));
    case 'tabel': return h('table', { class: 'sx-grid' }, h('thead', null, h('tr', null, h('th', { class: 'is-no', text: 'No' }), b.cols.map((c) => h('th', { class: c.narrow ? 'is-narrow' : null }, t(c.h))))),
      h('tbody', null, b.rows.map((r, i) => h('tr', null, h('td', { class: 'is-no', text: String(i + 1) }), r.map((c, j) => h('td', { class: b.cols[j] && b.cols[j].narrow ? 'is-narrow' : null }, t(c)))))));
    case 'tglttd': return h('div', { class: 'sx-right sx-tgl' }, t(b.text));
    case 'ttd': {
      const s = b.signers, rows = [];
      if (s.length === 1) rows.push(h('div', { class: 'ttd__row is-end' }, ttdCol(s[0], b.materai)));
      else for (let i = 0; i < s.length; i += 2) rows.push(h('div', { class: 'ttd__row' }, ttdCol(s[i], b.materai), s[i + 1] ? ttdCol(s[i + 1], b.materai) : h('div', { class: 'ttd__col' })));
      if (b.mengetahui) rows.push(h('div', { class: 'ttd__row is-mid' }, ttdCol(b.mengetahui, false, [h('span', { text: 'Mengetahui,' }), b.mengetahui.jabatan ? h('br') : null, ...(b.mengetahui.jabatan ? t(b.mengetahui.jabatan + ',') : [])].filter(Boolean))));
      return h('div', { class: 'ttd' }, rows);
    }
    case 'pagebreak': return h('div', { class: 'sx-break' });
    default: return null;
  }
}

/** Kertas A4 lengkap (kop + isi). Struktur tabel thead/tfoot agar margin atas/bawah berulang di tiap halaman cetak. */
export function renderPaper(blocks) {
  const kop = h('div', { class: 'sx-kop' },
    h('img', { class: 'sx-kop__l', src: '../assets/img/surat/logo-itera.png', alt: '' }),
    h('div', { class: 'sx-kop__c' }, h('div', { class: 'sx-kop__t' }, 'HIMPUNAN MAHASISWA MATEMATIKA', h('br'), 'FAKULTAS SAINS', h('br'), 'INSTITUT TEKNOLOGI SUMATERA'),
      h('div', { class: 'sx-kop__a' }, 'Sekretariat : Jl Terusan Ryacudu, Way Hui, Jati Agung, Lampung Selatan', h('br'), 'Email : ', h('span', { class: 'sx-link', text: 'himatika@lk.itera.ac.id' }))),
    h('img', { class: 'sx-kop__r', src: '../assets/img/surat/logo-himatika.png', alt: '' }));
  const body = h('div', { class: 'sx-body' }, kop, h('div', { class: 'sx-rule' }), blocks.map(node).filter(Boolean));
  return h('div', { class: 'paper' },
    h('div', { class: 'paper__bg', 'aria-hidden': 'true' }, h('img', { class: 'paper__wm', src: '../assets/img/surat/watermark.png', alt: '' }),
      h('div', { class: 'paper__stripe' }, h('i'), h('i'), h('i'))),
    h('table', { class: 'paper__tbl' }, h('thead', null, h('tr', null, h('td', null, h('div', { class: 'paper__sp paper__sp--top' })))),
      h('tfoot', null, h('tr', null, h('td', null, h('div', { class: 'paper__sp paper__sp--bot' })))),
      h('tbody', null, h('tr', null, h('td', { class: 'paper__cell' }, body)))));
}
