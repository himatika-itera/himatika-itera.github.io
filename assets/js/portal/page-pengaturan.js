/** Pengaturan Portal (PERM1): kabinet, tahun periode, dan opsi dropdown (departemen, kode tujuan, jenis surat). */
import { bootPortal, handleError } from './shell.js';
import { portalCall } from './api.js';
import { h } from '../components.js';
import { makeField } from '../admin/form.js';
import { toast, busy, dialog, confirmDialog, badge, loadingRows, stateBox } from '../admin/ui.js';

const KINDS = [
  ['departemen', 'Departemen', 'Singkatan departemen/kegiatan (mis. MB, KOMINFO) yang tertulis pada nomor surat; nama lengkap tampil di dropdown. Cocokkan dengan kolom departemen di PORTAL_USERS.'],
  ['kode_tujuan', 'Kode Tujuan surat', 'Mis. A, B, C — tampil di dropdown pengajuan nomor surat.'],
  ['jenis_surat', 'Jenis Surat', 'Singkatan (SU, SPm, SRT…) dan kode angka (01, 02…) pada nomor surat.']
];

bootPortal({ title: 'Pengaturan Portal', current: 'pengaturan', levels: ['PERM1'], async render(content) {
  const host = h('div'); content.replaceChildren(host); host.replaceChildren(loadingRows(4));
  async function load() {
    let d; try { d = await portalCall('portalGetOptions'); } catch (e) { host.replaceChildren(stateBox('Gagal memuat.', 'error', load)); await handleError(e); return; }
    paint(d);
  }
  function paint(d) {
    const F = {
      kabinet: makeField({ key: 'kabinet', label: 'Nama kabinet', type: 'text', max: 60, hint: 'Tampil di portal dan pada nomor surat ({kabinet}).' }),
      periode_tahun: makeField({ key: 'periode_tahun', label: 'Tahun periode (opsional)', type: 'text', max: 4, hint: 'Kosongkan agar otomatis mengikuti tahun berjalan (Januari–Desember).' })
    };
    F.format_nomor = makeField({ key: 'format_nomor', label: 'Format nomor surat', type: 'text', max: 200, hint: 'Placeholder: {kode} (kode angka jenis surat) {urut} {jenis} {kode_tujuan} {departemen} {kabinet} {tahun} {bulan} (bulan romawi). {urut} wajib ada. Contoh: {kode}.{urut}/{jenis}/{kode_tujuan}/{departemen}/HIMATIKA-ITERA/{bulan}/{tahun}' });
    F.urut_digit = makeField({ key: 'urut_digit', label: 'Jumlah digit nomor urut', type: 'select', options: [['1', '1 (1, 2, 3)'], ['2', '2 (01, 02)'], ['3', '3 (001, 002)'], ['4', '4 (0001)'], ['5', '5'], ['6', '6']] });
    F.urut_scope = makeField({ key: 'urut_scope', label: 'Cakupan urutan nomor', type: 'select', options: [['jenis_tahun', 'Per jenis surat per tahun (disarankan)'], ['tahun', 'Per tahun (semua jenis berbagi urutan)'], ['global', 'Satu urutan terus-menerus']] });
    F.kabinet.set(d.settings.kabinet); F.periode_tahun.set(d.settings.periode_tahun); F.format_nomor.set(d.settings.format_nomor || ''); F.urut_digit.set(d.settings.urut_digit || '3'); F.urut_scope.set(d.settings.urut_scope || 'jenis_tahun');
    const sample = h('p', { class: 'muted small' });
    const preview = () => { const v = { kode: '02', urut: ('000' + 1).slice(-(Number(F.urut_digit.get()) || 3)), jenis: 'SU', kode_tujuan: 'A', departemen: 'PSDM', kabinet: F.kabinet.get() || 'Kabinet', tahun: String(new Date().getFullYear()), bulan: ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][new Date().getMonth()] }; sample.textContent = 'Contoh: ' + (F.format_nomor.get() || d.settings.format_nomor || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)); };
    ['format_nomor', 'urut_digit', 'urut_scope', 'kabinet'].forEach((k) => F[k].el.addEventListener('input', preview)); preview();
    const save = h('button', { type: 'button', class: 'btn btn--primary', text: 'Simpan pengaturan' });
    save.addEventListener('click', () => busy(save, async () => {
      try { await portalCall('portalSaveSettings', { values: { kabinet: F.kabinet.get(), periode_tahun: F.periode_tahun.get(), format_nomor: F.format_nomor.get(), urut_digit: F.urut_digit.get(), urut_scope: F.urut_scope.get() } }); toast('Pengaturan disimpan.', 'success'); await load(); }
      catch (e) { if (e && e.code === 'VALIDATION_ERROR') toast(e.message, 'error'); else await handleError(e); }
    }));
    const cards = KINDS.map(([kind, label, hint]) => {
      const rows = d.options[kind].map((o) => h('tr', null, h('td', { 'data-label': 'Kode' }, h('code', { text: o.value })), kind === 'jenis_surat' ? h('td', { 'data-label': 'Kode angka', text: o.kode || '—' }) : null, h('td', { 'data-label': 'Nama', text: o.label }), h('td', { 'data-label': 'Status' }, badge(o.aktif ? 'Aktif' : 'Nonaktif', o.aktif ? 'ok' : '')),
        h('td', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Ubah', onclick: () => edit(kind, label, o) }), h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Hapus', onclick: () => del(kind, o) }))));
      return h('section', { class: 'card' }, h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, h('h3', { text: label }), h('p', { class: 'muted small', text: hint })), h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: '+ Tambah', onclick: () => edit(kind, label, null) })),
        rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, (kind === 'jenis_surat' ? ['Singkatan', 'Kode angka', 'Nama', 'Status', ''] : ['Kode', 'Nama', 'Status', '']).map((t) => h('th', { text: t })))), h('tbody', null, rows))) : h('p', { class: 'muted', text: 'Belum ada.' }));
    });
    host.replaceChildren(h('section', { class: 'card' }, h('h3', { text: 'Periode' }), h('div', { class: 'form-grid' }, F.kabinet.el, F.periode_tahun.el), h('h3', { text: 'Nomor Surat', style: 'margin-top:1rem' }), h('div', { class: 'form-grid' }, F.format_nomor.el, F.urut_digit.el, F.urut_scope.el), sample, save), h('div', { class: 'optgrid', style: 'margin-top:1rem' }, cards));
  }
  function edit(kind, label, o) {
    const F = {
      value: makeField({ key: 'value', label: 'Kode', type: 'text', required: true, max: 12, hint: 'Huruf/angka/tanda hubung, tanpa spasi. Tidak dapat diubah setelah dibuat.' }),
      label: makeField({ key: 'label', label: 'Nama', type: 'text', required: true, max: 80 }),
      kode: kind === 'jenis_surat' ? makeField({ key: 'kode', label: 'Kode angka (mis. 02)', type: 'text', max: 6, hint: 'Dipakai pada {kode} di nomor surat.' }) : null,
      urutan: makeField({ key: 'urutan', label: 'Urutan tampil', type: 'text', max: 3 }), aktif: makeField({ key: 'aktif', label: 'Aktif (muncul di dropdown)', type: 'checkbox' })
    };
    F.value.set(o ? o.value : ''); F.label.set(o ? o.label : ''); if (F.kode) F.kode.set(o ? o.kode || '' : ''); F.urutan.set(o ? o.urutan : 0); F.aktif.set(o ? o.aktif : true); if (o) F.value.input.disabled = true;
    dialog({ title: (o ? 'Ubah ' : 'Tambah ') + label, body: h('form', { class: 'form-grid form-grid--single', novalidate: true, onsubmit: (e) => e.preventDefault() }, F.value.el, F.label.el, F.kode ? F.kode.el : null, F.urutan.el, F.aktif.el),
      actions: [{ label: 'Batal', kind: 'ghost', onClick: (c) => c() }, { label: 'Simpan', kind: 'primary', onClick: (c, b) => busy(b, async () => {
        try { await portalCall('portalSaveOption', { data: { kind, value: F.value.get(), label: F.label.get(), urutan: Number(F.urutan.get()) || 0, aktif: F.aktif.get(), kode: F.kode ? F.kode.get() : '' } }); toast('Disimpan.', 'success'); c(); await load(); }
        catch (e) { if (e && e.code === 'VALIDATION_ERROR') toast(e.message, 'error'); else await handleError(e); }
      }) }] });
  }
  async function del(kind, o) {
    if (!(await confirmDialog({ title: 'Hapus opsi?', message: o.value + ' — ' + o.label + '. Data lama yang memakai kode ini tidak berubah.', confirmText: 'Hapus', danger: true }))) return;
    try { await portalCall('portalDeleteOption', { kind, value: o.value }); toast('Dihapus.', 'success'); await load(); } catch (e) { await handleError(e); }
  }
  await load();
} });
