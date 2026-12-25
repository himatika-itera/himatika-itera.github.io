/**
 * Buat Surat — semua PERM. Pilih jenis surat, isi formulir (elemen yang boleh diubah), pratinjau langsung,
 * lalu unduh .tex (untuk diunggah ke Nomor Surat / dikompilasi di Overleaf) atau PDF (cetak dari browser).
 * Murni di browser: tidak ada data surat yang dikirim ke server.
 */
import { bootPortal } from './shell.js';
import { h } from '../components.js';
import { toast } from '../admin/ui.js';
import { is } from './auth.js';
import { TEMPLATES, byId, tglID } from './surat-model.js';
import { toTex } from './surat-tex.js';
import { renderPaper } from './surat-html.js';

const KEY = 'himatika.buatsurat.';
const store = {
  get(id) { try { const s = localStorage.getItem(KEY + id); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  set(id, v) { try { localStorage.setItem(KEY + id, JSON.stringify(v)); } catch (e) { /* abaikan */ } },
  del(id) { try { localStorage.removeItem(KEY + id); } catch (e) { /* abaikan */ } }
};
let uidN = 0; const uid = () => 'bs' + (++uidN);

function download(name, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

bootPortal({ title: 'Buat Surat', current: 'buat', async render(content) {
  let tpl = byId(new URLSearchParams(location.search).get('jenis')) || byId(store.get('_last')) || TEMPLATES[0];
  let v = null;
  const formPane = h('div', { class: 'buat__form' }), preview = h('div', { class: 'buat__paper', id: 'paper-host' });
  let raf = 0;

  const blocks = () => tpl.build(v);
  const refresh = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { preview.replaceChildren(renderPaper(blocks())); store.set(tpl.id, v); });
  };

  function control(f) {
    const id = uid(), label = h('label', { class: 'field__label', for: id, text: f.label });
    const hint = f.hint ? h('p', { class: 'field__hint', text: f.hint }) : null;
    if (f.type === 'check') {
      const cb = h('input', { type: 'checkbox', id: id }); cb.checked = !!v[f.k]; cb.addEventListener('change', () => { v[f.k] = cb.checked; refresh(); });
      return h('div', { class: 'field field--check' }, cb, h('label', { for: id, text: ' ' + f.label }));
    }
    if (f.type === 'rows') return rowsEditor(f, id, label, hint);
    const el = (f.type === 'textarea' || f.type === 'lines')
      ? h('textarea', { id: id, class: 'textarea', rows: f.type === 'lines' ? 5 : 4, maxlength: 6000 })
      : h('input', { id: id, class: 'input', type: f.type === 'date' ? 'date' : 'text', maxlength: 600 });
    el.value = v[f.k] == null ? '' : v[f.k];
    el.addEventListener('input', () => { v[f.k] = el.value; refresh(); });
    return h('div', { class: 'field' }, label, el, hint);
  }

  function rowsEditor(f, id, label, hint) {
    const list = h('div', { class: 'rowsed__list' });
    const max = f.max || 200;
    const draw = () => {
      list.replaceChildren(...v[f.k].map((row, i) => h('div', { class: 'rowsed__row' },
        f.cols.map((c) => {
          const inp = c.area ? h('textarea', { class: 'textarea', rows: 3, 'aria-label': c.label + ' baris ' + (i + 1), placeholder: c.label, maxlength: 3000 }) : h('input', { class: 'input', type: 'text', 'aria-label': c.label + ' baris ' + (i + 1), placeholder: c.label, maxlength: 600 });
          inp.value = row[c.k] || ''; inp.addEventListener('input', () => { row[c.k] = inp.value; refresh(); });
          return inp;
        }),
        h('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'aria-label': 'Hapus baris ' + (i + 1), text: '✕', onclick: () => { v[f.k].splice(i, 1); draw(); refresh(); } }))));
      add.hidden = v[f.k].length >= max;
    };
    const add = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: '+ Tambah baris', onclick: () => { v[f.k].push(Object.fromEntries(f.cols.map((c) => [c.k, '']))); draw(); refresh(); } });
    draw();
    return h('div', { class: 'field' }, h('span', { class: 'field__label', id: id, text: f.label }), list, add, hint);
  }

  function load(id, fresh) {
    tpl = byId(id) || TEMPLATES[0];
    const saved = fresh ? null : store.get(tpl.id);
    v = Object.assign(tpl.defaults(), saved || {});
    store.set('_last', tpl.id);
    drawForm(); refresh();
  }

  function drawForm() {
    const sel = h('select', { class: 'select', id: 'surat-jenis', 'aria-label': 'Jenis surat' }, TEMPLATES.map((x) => h('option', { value: x.id, text: x.nama, selected: x.id === tpl.id })));
    sel.addEventListener('change', () => load(sel.value));
    formPane.replaceChildren(
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'surat-jenis', text: 'Jenis surat' }), sel, h('p', { class: 'field__hint', text: tpl.desc })),
      h('div', { class: 'buat__fields' }, tpl.fields.map(control)),
      h('p', { class: 'field__hint', text: 'Isian tersimpan otomatis di browser ini (tidak dikirim ke server). Teks mendukung **tebal** dan //miring//.' }));
  }

  const fname = () => tpl.id + '-' + (v.tanggal || 'surat');
  const bar = h('div', { class: 'buat__bar' },
    h('button', { type: 'button', class: 'btn btn--primary', id: 'btn-tex', text: '⬇ Unduh .tex', onclick: () => { download(fname() + '.tex', toTex(blocks(), { nama: tpl.nama }), 'application/x-tex'); toast('Berkas .tex diunduh. Unggah di menu Nomor Surat untuk memberi nomor.', 'success', 6000); } }),
    h('button', { type: 'button', class: 'btn', id: 'btn-pdf', text: '⬇ Unduh PDF', onclick: () => {
      const old = document.title; document.title = fname();
      toast('Di dialog cetak pilih "Simpan sebagai PDF" dan matikan "Header dan footer".', 'info', 7000);
      setTimeout(() => { window.print(); document.title = old; }, 250);
    } }),
    h('button', { type: 'button', class: 'btn btn--ghost', id: 'btn-reset', text: 'Atur ulang', onclick: () => { if (confirm('Kembalikan isian jenis surat ini ke bawaan?')) { store.del(tpl.id); load(tpl.id, true); } } }),
    is('PERM1', 'PERM2') ? h('a', { class: 'btn btn--ghost', href: 'surat.html', text: '✉ Ke Nomor Surat' }) : null);

  content.replaceChildren(h('div', { class: 'buat' }, h('div', { class: 'buat__side' }, bar, formPane), h('div', { class: 'buat__view' }, h('p', { class: 'field__hint buat__note', text: 'Pratinjau. PDF dicetak dari pratinjau ini; .tex dikompilasi di Overleaf dan hasilnya identik dengan templat resmi.' }), preview)));
  load(tpl.id);
} });
