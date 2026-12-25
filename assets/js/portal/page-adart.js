/**
 * AD/ART — pembaca bergaya undang-undang (Bab > Pasal > Ayat > Poin, nomor otomatis) + editor blok untuk PERM1.
 * Seluruh teks dirender dengan textContent. Penyimpanan memakai versi (optimistic locking) dari server.
 */
import { bootPortal, handleError } from './shell.js';
import { portalCall } from './api.js';
import { h } from '../components.js';
import { is } from './auth.js';
import { toast, busy, confirmDialog, loadingRows, stateBox, fmtDateTime } from '../admin/ui.js';

const DOCS = [['AD', 'Anggaran Dasar (AD)'], ['ART', 'Anggaran Rumah Tangga (ART)']];
const ROMAN = (n) => { const m = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let r = ''; m.forEach(([v, s]) => { while (n >= v) { r += s; n -= v; } }); return r; };
const LETTER = (i) => { let s = '', n = i; do { s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s; };
const blank = () => ({ pembukaan: '', bab: [], penutup: '' });
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---------- pembaca ----------
function reader(doc, titleText) {
  const isi = doc.isi;
  if (!isi.bab.length && !isi.pembukaan && !isi.penutup) return h('div', { class: 'empty' }, h('p', { text: titleText + ' belum diisi.' }));
  let pn = 0; const toc = [h('strong', { text: 'Daftar isi' })]; const body = [];
  if (isi.pembukaan) body.push(h('p', { class: 'law__pre', text: isi.pembukaan }));
  isi.bab.forEach((b, bi) => {
    const bid = 'bab-' + (bi + 1);
    toc.push(h('a', { class: 'toc-bab', href: '#' + bid, text: 'BAB ' + ROMAN(bi + 1) + ' — ' + b.judul }));
    body.push(h('div', { class: 'law__bab', id: bid }, h('small', { text: 'BAB ' + ROMAN(bi + 1) }), h('h3', { text: b.judul })));
    b.pasal.forEach((ps) => {
      pn++; const pid = 'pasal-' + pn;
      toc.push(h('a', { class: 'toc-pasal', href: '#' + pid, text: 'Pasal ' + pn + (ps.judul ? ' · ' + ps.judul : '') }));
      const solo = ps.ayat.length === 1;
      body.push(h('section', { class: 'law__pasal', id: pid }, h('h4', { text: 'Pasal ' + pn }), ps.judul ? h('p', { class: 'judul', text: ps.judul }) : null,
        ps.ayat.map((a, ai) => h('div', { class: 'law__ayat' + (solo ? ' law__ayat--solo' : '') },
          solo ? null : h('span', { text: '(' + (ai + 1) + ')' }), a.teks ? h('p', { text: a.teks }) : null,
          a.poin.length ? h('ol', { class: 'law__poin' }, a.poin.map((t, i) => h('li', null, h('span', { text: LETTER(i) + '.' }), h('span', { text: t })))) : null))));
    });
  });
  if (isi.penutup) body.push(h('p', { class: 'law__end', text: isi.penutup }));
  return h('div', { class: 'doc' }, h('nav', { class: 'doc__toc', 'aria-label': 'Daftar isi' }, toc), h('article', { class: 'law' }, body));
}

// ---------- editor blok ----------
function editor(draft, rerender) {
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; rerender(); };
  const tools = (arr, i, label) => h('div', { class: 'blk__tools' },
    h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Naikkan ' + label, text: '↑', disabled: i === 0, onclick: () => move(arr, i, -1) }),
    h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Turunkan ' + label, text: '↓', disabled: i === arr.length - 1, onclick: () => move(arr, i, 1) }),
    h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Hapus ' + label, text: '🗑', onclick: async () => { if (await confirmDialog({ title: 'Hapus ' + label + '?', message: 'Isi di dalamnya ikut terhapus (belum tersimpan sampai Anda menekan Simpan).', confirmText: 'Hapus', danger: true })) { arr.splice(i, 1); rerender(); } } }));
  const bind = (el, obj, key) => { el.value = obj[key]; el.addEventListener('input', () => { obj[key] = el.value; onDirty(); }); return el; };
  const ta = (obj, key, label, rows, max) => bind(h('textarea', { class: 'textarea', rows: rows || 2, maxlength: max, 'aria-label': label }), obj, key);
  const inp = (obj, key, label, max, ph) => bind(h('input', { class: 'input', type: 'text', maxlength: max, 'aria-label': label, placeholder: ph || '' }), obj, key);
  let pn = 0;
  const babs = draft.bab.map((b, bi) => {
    const pasals = b.pasal.map((ps, pi) => {
      pn++; const num = pn;
      const ayats = ps.ayat.map((a, ai) => {
        const poins = a.poin.map((t, ti) => {
          const holder = { v: t }; const row = h('div', { class: 'blk blk--poin' }, h('div', { class: 'blk__head' }, h('span', { class: 'blk__tag', text: 'Poin ' + LETTER(ti) }),
            (() => { const i = bind(h('input', { class: 'input', type: 'text', maxlength: 2000, 'aria-label': 'Isi poin ' + LETTER(ti) }), holder, 'v'); i.addEventListener('input', () => { a.poin[ti] = holder.v; }); return i; })(), tools(a.poin, ti, 'poin ' + LETTER(ti))));
          return row;
        });
        return h('div', { class: 'blk blk--ayat' }, h('div', { class: 'blk__head' }, h('span', { class: 'blk__tag', text: ps.ayat.length > 1 ? 'Ayat (' + (ai + 1) + ')' : 'Isi pasal' }), tools(ps.ayat, ai, 'ayat ' + (ai + 1))),
          ta(a, 'teks', 'Isi ayat', 3, 4000), poins, h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: '+ Poin (a, b, c…)', onclick: () => { a.poin.push(''); rerender(); } }));
      });
      return h('div', { class: 'blk blk--pasal' }, h('div', { class: 'blk__head' }, h('span', { class: 'blk__tag', text: 'Pasal ' + num }), inp(ps, 'judul', 'Judul pasal (opsional)', 200, 'Judul pasal (opsional)'), tools(b.pasal, pi, 'pasal ' + num)),
        ayats, h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: '+ Ayat', onclick: () => { ps.ayat.push({ teks: '', poin: [] }); rerender(); } }));
    });
    return h('div', { class: 'blk blk--bab' }, h('div', { class: 'blk__head' }, h('span', { class: 'blk__tag', text: 'BAB ' + ROMAN(bi + 1) }), inp(b, 'judul', 'Judul bab', 200, 'Judul bab, mis. KETENTUAN UMUM'), tools(draft.bab, bi, 'bab ' + ROMAN(bi + 1))),
      pasals, h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: '+ Pasal', onclick: () => { b.pasal.push({ judul: '', ayat: [{ teks: '', poin: [] }] }); rerender(); } }));
  });
  return h('div', { class: 'ed' },
    h('div', { class: 'field' }, h('label', { class: 'field__label', text: 'Pembukaan / Mukadimah (opsional)' }), ta(draft, 'pembukaan', 'Pembukaan', 4, 6000)),
    babs, h('button', { type: 'button', class: 'btn btn--dark', text: '+ Bab', onclick: () => { draft.bab.push({ judul: '', pasal: [] }); rerender(); } }),
    h('div', { class: 'field' }, h('label', { class: 'field__label', text: 'Penutup (opsional)' }), ta(draft, 'penutup', 'Penutup', 3, 6000)));
}

let dirty = false;
const onDirty = () => { dirty = true; };
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

bootPortal({ title: 'AD/ART', current: 'adart', async render(content) {
  const canEdit = is('PERM1');
  let cur = (new URLSearchParams(location.search).get('d') || 'AD').toUpperCase(); if (cur !== 'AD' && cur !== 'ART') cur = 'AD';
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), view = h('div');
  content.replaceChildren(tabs, view);

  async function show(dok) {
    if (dirty && !(await confirmDialog({ title: 'Buang perubahan?', message: 'Ada perubahan yang belum disimpan.', confirmText: 'Buang', danger: true }))) return;
    dirty = false; cur = dok;
    tabs.replaceChildren(...DOCS.map((d) => h('button', { type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(d[0] === cur), text: d[1], onclick: () => { if (d[0] !== cur) show(d[0]); } })));
    view.replaceChildren(loadingRows(5));
    let doc;
    try { doc = await portalCall('portalGetAdArt', { dokumen: dok }); } catch (e) { view.replaceChildren(stateBox('Gagal memuat dokumen.', 'error', () => show(dok))); await handleError(e); return; }
    paint(doc);
  }

  function paint(doc) {
    const title = DOCS.find((d) => d[0] === doc.dokumen)[1];
    const meta = h('p', { class: 'muted small', text: doc.updated_at ? 'Terakhir diperbarui ' + fmtDateTime(doc.updated_at) + (doc.updated_by ? ' oleh ' + doc.updated_by : '') : 'Belum pernah disimpan.' });
    const bar = h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, meta), canEdit ? h('button', { type: 'button', class: 'btn btn--primary', text: '✏️ Ubah ' + doc.dokumen, onclick: () => edit(doc) }) : null);
    view.replaceChildren(bar, reader(doc, title));
  }

  function edit(doc) {
    const draft = clone(doc.isi || blank()); dirty = false;
    const host = h('div');
    const redraw = () => { host.replaceChildren(editor(draft, redraw)); onDirty(); };
    const save = h('button', { type: 'button', class: 'btn btn--primary', text: 'Simpan' });
    const cancel = h('button', { type: 'button', class: 'btn btn--ghost', text: 'Batal', onclick: async () => { if (!dirty || await confirmDialog({ title: 'Batalkan perubahan?', message: 'Perubahan yang belum disimpan akan hilang.', confirmText: 'Buang', danger: true })) { dirty = false; paint(doc); } } });
    save.addEventListener('click', () => busy(save, async () => {
      try {
        const r = await portalCall('portalSaveAdArt', { dokumen: doc.dokumen, base_versi: doc.versi, isi: draft });
        dirty = false; toast('Tersimpan.', 'success');
        doc = { dokumen: doc.dokumen, versi: r.versi, updated_at: r.updated_at, updated_by: r.updated_by, isi: clone(draft) }; paint(doc);
      } catch (e) { if (e && (e.code === 'VALIDATION_ERROR' || e.code === 'CONFLICT')) toast(e.message, 'error', 9000); else await handleError(e); }
    }));
    view.replaceChildren(h('div', { class: 'alert alert--info', text: 'Mode ubah: nomor bab, pasal, ayat, dan poin dihitung otomatis. Perubahan baru berlaku untuk semua anggota setelah Anda menekan Simpan.' }),
      host, h('div', { class: 'savebar' }, cancel, save));
    host.replaceChildren(editor(draft, redraw)); dirty = false;
  }

  await show(cur);
} });
