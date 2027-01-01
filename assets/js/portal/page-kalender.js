/**
 * Kalender Program Kerja — 12 bulan pada tahun periode + daftar agenda.
 * PERM2 mengajukan tanggal; PERM1 menyetujui/menolak/mengubah/membuat langsung; PERM3 hanya melihat (yang disetujui).
 */
import { bootPortal, handleError } from './shell.js';
import { portalCall } from './api.js';
import { h } from '../components.js';
import { is, perm } from './auth.js';
import { makeField } from '../admin/form.js';
import { toast, busy, dialog, confirmDialog, badge, loadingRows, stateBox } from '../admin/ui.js';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => y + '-' + pad(m + 1) + '-' + pad(d);
const fmt = (s) => { const [y, m, d] = s.split('-').map(Number); return d + ' ' + MONTHS[m - 1].slice(0, 3) + ' ' + y; };
const range = (it) => (it.tanggal_mulai === it.tanggal_selesai ? fmt(it.tanggal_mulai) : fmt(it.tanggal_mulai) + ' – ' + fmt(it.tanggal_selesai));
const STATUS = { DISETUJUI: ['Disetujui', 'ok'], PENGAJUAN: ['Menunggu', 'warn'], DITOLAK: ['Ditolak', 'danger'] };
const MAX_TITIK = 3; // titik warna per tanggal (ditumpuk); selebihnya jadi bulatan berisi jumlah sisa
// Kode warna di keterangan: {#RGB} atau {#RRGGBB} -> titik kecil di bawah tanggal. Kode tidak ditampilkan di keterangan.
const WARNA_RE = /\{#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\}/;
const WARNA_ALL = new RegExp(WARNA_RE.source, 'g');
export const warnaDari = (desk) => { const m = WARNA_RE.exec(String(desk || '')); return m ? '#' + m[1].toLowerCase() : ''; };
export const teksDeskripsi = (desk) => String(desk || '').replace(WARNA_ALL, '').replace(/[ \t]+\n/g, '\n').replace(/\s{2,}/g, ' ').trim();
const todayWib = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

bootPortal({ title: 'Kalender Program Kerja', current: 'kalender', async render(content, { user }) {
  const body = h('div'); content.replaceChildren(body); body.replaceChildren(loadingRows(6));
  let data, opts;
  const deptLabel = (v) => { const o = ((opts && opts.options.departemen) || []).find((x) => x.value === v); return o ? o.label : v; };
  async function load() {
    try { [data, opts] = await Promise.all([portalCall('portalGetKalender', {}), portalCall('portalGetOptions')]); }
    catch (e) { body.replaceChildren(stateBox('Gagal memuat kalender.', 'error', load)); await handleError(e); return; }
    paint();
  }

  // ----- dialog -----
  function requestForm(it, defaultDate) {
    const isMgr = is('PERM1'), edit = !!it, F = {};
    const deptOpts = ((opts.options.departemen) || []).map((o) => [o.value, o.label]);
    const specs = [
      { key: 'judul', label: 'Nama program kerja', type: 'text', required: true, max: 120 },
      isMgr ? (deptOpts.length ? { key: 'departemen', label: 'Departemen', type: 'select', options: deptOpts } : { key: 'departemen', label: 'Departemen', type: 'text', required: true, max: 40 }) : null,
      { key: 'tanggal_mulai', label: 'Tanggal mulai', type: 'date', required: true }, { key: 'tanggal_selesai', label: 'Tanggal selesai', type: 'date', required: true },
      { key: 'deskripsi', label: 'Keterangan (opsional) — tambahkan {#ff0000} untuk warna titik di kalender', type: 'textarea', max: 1000, rows: 3 }
    ].filter(Boolean);
    const form = h('form', { class: 'form-grid form-grid--single', novalidate: true, onsubmit: (e) => e.preventDefault() });
    specs.forEach((s) => { const f = makeField(s); F[s.key] = f; form.append(f.el); f.set(it ? it[s.key] : (s.key.indexOf('tanggal') === 0 ? defaultDate || '' : '')); });
    if (!isMgr) form.prepend(h('p', { class: 'muted small', text: 'Departemen: ' + deptLabel(user.departemen || '—') + '. Pengajuan akan diputuskan oleh pengurus inti.' }));
    const submit = async (force, b, close) => {
      const data_ = {}; specs.forEach((s) => { data_[s.key] = F[s.key].get(); });
      await busy(b, async () => {
        try {
          if (isMgr) { await portalCall('portalSaveKalender', Object.assign({ data: Object.assign({}, data_, { force: !!force }) }, edit ? { id: it.id } : {})); toast('Agenda disimpan.', 'success'); }
          else { const r = await portalCall('portalRequestKalender', { data: data_ }); toast(r.bentrok ? 'Pengajuan terkirim. Perhatian: tanggal bentrok dengan program yang sudah disetujui.' : 'Pengajuan terkirim.', r.bentrok ? 'info' : 'success', 7000); }
          close(); await load();
        } catch (e) {
          if (e && e.code === 'CONFLICT' && isMgr && !force && await confirmDialog({ title: 'Tanggal bentrok', message: e.message + ' Tetap simpan?', confirmText: 'Tetap simpan' })) return submit(true, b, close);
          if (e && (e.code === 'VALIDATION_ERROR' || e.code === 'CONFLICT')) toast(e.message, 'error', 8000); else await handleError(e);
        }
      });
    };
    dialog({ title: edit ? 'Ubah agenda' : (isMgr ? 'Tambah agenda' : 'Ajukan penggunaan tanggal'), body: form, actions: [{ label: 'Batal', kind: 'ghost', onClick: (c) => c() }, { label: isMgr ? 'Simpan' : 'Kirim pengajuan', kind: 'primary', onClick: (c, b) => submit(false, b, c) }] });
  }

  function decide(it, keputusan) {
    const note = makeField({ key: 'catatan', label: keputusan === 'TOLAK' ? 'Alasan penolakan *' : 'Catatan (opsional)', type: 'textarea', max: 500, rows: 3 });
    const go = async (force, b, close) => busy(b, async () => {
      try { await portalCall('portalDecideKalender', { id: it.id, keputusan, catatan: note.get(), force: !!force }); toast(keputusan === 'SETUJU' ? 'Disetujui.' : 'Ditolak.', 'success'); close(); await load(); }
      catch (e) {
        if (e && e.code === 'CONFLICT' && keputusan === 'SETUJU' && !force && await confirmDialog({ title: 'Tanggal bentrok', message: e.message + ' Setujui tetap?', confirmText: 'Setujui tetap' })) return go(true, b, close);
        if (e && (e.code === 'VALIDATION_ERROR' || e.code === 'CONFLICT')) toast(e.message, 'error', 8000); else await handleError(e);
      }
    });
    dialog({ title: (keputusan === 'SETUJU' ? 'Setujui: ' : 'Tolak: ') + it.judul, body: h('div', null, h('p', { text: deptLabel(it.departemen) + ' · ' + range(it) }), note.el),
      actions: [{ label: 'Batal', kind: 'ghost', onClick: (c) => c() }, { label: keputusan === 'SETUJU' ? 'Setujui' : 'Tolak', kind: keputusan === 'SETUJU' ? 'primary' : 'danger', onClick: (c, b) => go(false, b, c) }] });
  }
  async function remove(it) {
    if (!(await confirmDialog({ title: 'Hapus agenda?', message: it.judul, confirmText: 'Hapus', danger: true }))) return;
    try { await portalCall('portalDeleteKalender', { id: it.id }); toast('Dihapus.', 'success'); await load(); } catch (e) { await handleError(e); }
  }
  async function cancel(it) {
    if (!(await confirmDialog({ title: 'Batalkan pengajuan?', message: it.judul, confirmText: 'Batalkan pengajuan', danger: true }))) return;
    try { await portalCall('portalCancelKalender', { id: it.id }); toast('Pengajuan dibatalkan.', 'success'); await load(); } catch (e) { await handleError(e); }
  }

  function actions(it) {
    const out = [], mgr = is('PERM1');
    if (mgr && it.status === 'PENGAJUAN') out.push(h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: 'Setujui', onclick: () => decide(it, 'SETUJU') }), h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Tolak', onclick: () => decide(it, 'TOLAK') }));
    if (mgr) out.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Ubah', onclick: () => requestForm(it) }), h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Hapus', onclick: () => remove(it) }));
    if (is('PERM2') && it.mine && it.status === 'PENGAJUAN') out.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Batalkan', onclick: () => cancel(it) }));
    return out;
  }

  function dayDialog(date, list) {
    const mgr = is('PERM1'), req = is('PERM2');
    const items = list.length ? h('ul', { class: 'agenda' }, list.map((it) => agendaRow(it, true))) : h('p', { class: 'muted', text: 'Belum ada agenda pada tanggal ini.' });
    const acts = [{ label: 'Tutup', kind: 'ghost', onClick: (c) => c() }];
    if (mgr) acts.push({ label: '+ Tambah agenda', kind: 'primary', onClick: (c) => { c(); requestForm(null, date); } });
    if (req && date >= todayWib()) acts.push({ label: 'Ajukan tanggal ini', kind: 'primary', onClick: (c) => { c(); requestForm(null, date); } });
    dialog({ title: fmt(date), body: items, actions: acts });
  }

  function agendaRow(it, compact) {
    const st = STATUS[it.status] || [it.status, ''];
    return h('li', { class: 'ag' }, h('div', { class: 'ag__date', text: range(it) }),
      h('div', null, h('h4', { text: it.judul }), h('p', { text: deptLabel(it.departemen) + (teksDeskripsi(it.deskripsi) ? ' — ' + teksDeskripsi(it.deskripsi) : '') }),
        it.status === 'DITOLAK' && it.catatan_keputusan ? h('p', { text: 'Alasan penolakan: ' + it.catatan_keputusan }) : null,
        h('div', { style: 'margin-top:.35rem' }, badge(st[0], st[1]), it.diajukan_oleh && !compact ? h('span', { class: 'muted small', text: ' diajukan oleh ' + it.diajukan_oleh }) : null)),
      h('div', { class: 'ag__act' }, compact ? null : actions(it)));
  }

  // ----- tampilan utama -----
  function paint() {
    const tahun = data.tahun, items = data.items, today = todayWib();
    const dayMap = {};
    items.forEach((it) => { const [y1, m1, d1] = it.tanggal_mulai.split('-').map(Number), [, m2, d2] = it.tanggal_selesai.split('-').map(Number);
      for (let m = m1; m <= m2; m++) for (let d = (m === m1 ? d1 : 1); d <= (m === m2 ? d2 : new Date(y1, m, 0).getDate()); d++) (dayMap[ymd(y1, m - 1, d)] = dayMap[ymd(y1, m - 1, d)] || []).push(it); });

    const months = MONTHS.map((name, m) => {
      const first = (new Date(tahun, m, 1).getDay() + 6) % 7, days = new Date(tahun, m + 1, 0).getDate(), cells = [];
      DOW.forEach((d) => cells.push(h('div', { class: 'cal__dow', text: d })));
      for (let i = 0; i < first; i++) cells.push(h('span', { class: 'cal__d cal__d--off' }));
      for (let d = 1; d <= days; d++) {
        const key = ymd(tahun, m, d), list = dayMap[key] || [], ok = list.some((x) => x.status === 'DISETUJUI'), pend = !ok && list.some((x) => x.status === 'PENGAJUAN');
        const cls = 'cal__d' + (key === today ? ' cal__d--today' : '');
        const aktif = list.filter((x) => x.status === 'DISETUJUI' || x.status === 'PENGAJUAN'), sisa = aktif.length - MAX_TITIK;
        const dots = aktif.slice(0, MAX_TITIK).map((x) => {
          const dot = h('i', { class: 'cal__dot' + (x.status === 'PENGAJUAN' ? ' cal__dot--pend' : '') }), c = warnaDari(x.deskripsi);
          if (c) dot.style.setProperty('--dot', c);
          return dot;
        });
        if (sisa > 0) dots.push(h('b', { class: 'cal__more', text: String(sisa), title: sisa + ' agenda lainnya', 'aria-hidden': 'true' }));
        cells.push(h('button', { type: 'button', class: cls, 'aria-label': d + ' ' + name + ' ' + tahun + (list.length ? ', ' + list.length + ' agenda' : ''), onclick: () => dayDialog(key, list) }, h('span', { class: 'cal__n', text: String(d) }), dots.length ? h('span', { class: 'cal__dots' }, dots) : null));
      }
      return h('section', { class: 'month' + (today.slice(0, 7) === tahun + '-' + pad(m + 1) ? ' is-now' : '') }, h('h3', { text: name }), h('div', { class: 'cal' }, cells));
    });

    let filter = 'SEMUA';
    const agendaHost = h('div');
    const drawAgenda = () => {
      const list = items.filter((it) => filter === 'SEMUA' || it.status === filter);
      agendaHost.replaceChildren(list.length ? h('ul', { class: 'agenda' }, list.map((it) => agendaRow(it, false))) : h('div', { class: 'empty', text: 'Belum ada agenda.' }));
    };
    const pending = items.filter((i) => i.status === 'PENGAJUAN').length;
    const filt = (is('PERM1') || is('PERM2')) ? h('select', { class: 'select', 'aria-label': 'Filter status', style: 'width:auto', onchange: (e) => { filter = e.target.value; drawAgenda(); } },
      [['SEMUA', 'Semua status'], ['DISETUJUI', 'Disetujui'], ['PENGAJUAN', 'Menunggu'], ['DITOLAK', 'Ditolak']].map((o) => h('option', { value: o[0], text: o[1] }))) : null;
    const add = is('PERM1') ? h('button', { type: 'button', class: 'btn btn--primary', text: '+ Tambah agenda', onclick: () => requestForm(null) })
      : is('PERM2') ? h('button', { type: 'button', class: 'btn btn--primary', text: '+ Ajukan tanggal', onclick: () => requestForm(null) }) : null;
    body.replaceChildren(
      h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, h('h2', { text: 'Periode ' + tahun + (data.periode.kabinet ? ' · ' + data.periode.kabinet : '') }),
        h('p', { class: 'muted small', text: perm() === 'PERM3' ? 'Anda dapat melihat program kerja yang sudah disetujui.' : perm() === 'PERM2' ? 'Klik tanggal untuk mengajukan. Pengajuan diputuskan oleh pengurus inti.' : 'Klik tanggal untuk menambah agenda langsung. ' + (pending ? pending + ' pengajuan menunggu keputusan.' : 'Tidak ada pengajuan tertunda.') })), add),
      h('div', { class: 'legend' }, h('span', null, h('i', { style: 'background:var(--a-accent);width:.6rem;height:.6rem;border-radius:50%;margin-right:.4rem' }), 'Disetujui (warna titik sesuai keterangan)'), h('span', null, h('i', { style: 'border:2px solid #d99a0b;width:.6rem;height:.6rem;border-radius:50%;margin-right:.4rem' }), 'Menunggu persetujuan'), h('span', null, h('i', { style: 'outline:2px solid var(--a-nav);outline-offset:-2px' }), 'Hari ini')),
      h('div', { class: 'months' }, months),
      h('div', { class: 'toolbar', style: 'margin-top:1.5rem' }, h('div', { class: 'grow' }, h('h2', { text: 'Daftar agenda' })), filt), agendaHost);
    drawAgenda();
  }
  await load();
} });
