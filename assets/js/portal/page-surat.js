/**
 * Nomor Surat — PERM2/PERM1 mengajukan (unggah .tex LaTeX + detail); PERM1 menyetujui: nomor otomatis menggantikan {{NOMOR SURAT}} di berkas.
 * Tab "Database Nomor" (PERM1): seluruh nomor yang terbit + pencatatan manual nomor lama agar urutan berlanjut.
 */
import { bootPortal, handleError } from './shell.js';
import { portalCall } from './api.js';
import { h } from '../components.js';
import { is } from './auth.js';
import { makeField } from '../admin/form.js';
import { toast, busy, dialog, confirmDialog, badge, loadingRows, stateBox } from '../admin/ui.js';

const MAX = 1024 * 1024;
const MAX_JML = 150;
const STATUS = { DISETUJUI: ['Disetujui', 'ok'], PENGAJUAN: ['Menunggu', 'warn'], DITOLAK: ['Ditolak', 'danger'] };
const fmtDate = (s) => { try { return new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return s; } };

function readB64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('Gagal membaca file'));
    r.readAsDataURL(file);
  });
}
function saveBlob(filename, b64, mime) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u8], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

bootPortal({ title: 'Nomor Surat', current: 'surat', levels: ['PERM1', 'PERM2'], async render(content, { user }) {
  const mgr = is('PERM1');
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), view = h('div');
  content.replaceChildren(tabs, view);
  let opts, tab = 'order';
  const label = (kind, v) => { const o = ((opts && opts.options[kind]) || []).find((x) => x.value === v); return o ? o.label : v; };
  const sel = (kind) => (opts.options[kind] || []).filter((o) => o.aktif !== false).map((o) => [o.value, o.value + ' — ' + o.label.replace(/^[A-Za-z0-9\-]+\s*—\s*/, '')]);

  async function download(it, jenis) {
    try { const r = await portalCall('portalDownloadSurat', { id: it.id, jenis }); saveBlob(r.filename, r.data_base64, r.mime_type); }
    catch (e) { await handleError(e); }
  }

  function orderForm() {
    const F = {
      tujuan: makeField({ key: 'tujuan', label: 'Tujuan surat', type: 'text', required: true, max: 200, hint: 'Mis. Dosen Pembina, Ketua Program Studi, PT Contoh' }),
      kode_tujuan: makeField({ key: 'kode_tujuan', label: 'Kode tujuan', type: 'select', options: sel('kode_tujuan') }),
      jenis_surat: makeField({ key: 'jenis_surat', label: 'Jenis surat', type: 'select', options: sel('jenis_surat') }),
      perihal: makeField({ key: 'perihal', label: 'Perihal', type: 'text', required: true, max: 300 })
    };
    const dep = mgr ? makeField({ key: 'departemen', label: 'Departemen bersangkutan', type: 'select', options: sel('departemen') }) : null;
    const file = h('input', { type: 'file', class: 'input', id: 'surat-file', accept: '.tex,text/x-tex,text/plain' });
    const jml = h('input', { type: 'range', id: 'surat-jumlah', min: '1', max: String(MAX_JML), step: '1', value: '1', class: 'slider', 'aria-label': 'Jumlah nomor' });
    const jmlOut = h('output', { class: 'slider__out', for: 'surat-jumlah', text: '1' });
    jml.addEventListener('input', () => { jmlOut.textContent = jml.value; hint.textContent = Number(jml.value) > 1 ? 'Satu berkas akan memuat ' + jml.value + ' nomor berurutan (mis. sertifikat). Isi dokumen digandakan otomatis (jika ada 1 penanda {{NOMOR SURAT}}), atau berkas sudah memuat tepat ' + jml.value + ' penanda.' : 'Geser untuk meminta banyak nomor dalam satu dokumen (maks. ' + MAX_JML + ').'; });
    const hint = h('p', { class: 'field__hint muted small', text: 'Geser untuk meminta banyak nomor dalam satu dokumen (maks. ' + MAX_JML + ').' });
    const form = h('form', { class: 'form-grid form-grid--single', novalidate: true, onsubmit: (e) => e.preventDefault() },
      mgr ? null : h('p', { class: 'muted small', text: 'Departemen: ' + (label('departemen', user.departemen) || '—') + ' (sesuai akun Anda).' }),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'surat-file', text: 'Berkas surat (.tex, maks. 1 MB) *' }), file,
        h('p', { class: 'field__hint muted small', text: 'Berkas harus memuat penanda {{NOMOR SURAT}} — diganti otomatis setelah disetujui. Hasilnya berkas .tex untuk dikompilasi (mis. di Overleaf).' }), h('a', { class: 'small', href: '../templat-surat/himatika-templat-surat.zip', download: '', text: '⬇ Unduh templat surat HIMATIKA (.zip untuk Overleaf)' })),
      F.tujuan.el, F.kode_tujuan.el, F.jenis_surat.el, dep ? dep.el : null, F.perihal.el,
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'surat-jumlah', text: 'Jumlah nomor' }), h('div', { class: 'slider__row' }, jml, jmlOut), hint));
    const submit = (b, close) => busy(b, async () => {
      const f = file.files && file.files[0];
      if (!f) return toast('Pilih berkas .tex terlebih dahulu.', 'error');
      if (!/\.tex$/i.test(f.name)) return toast('File harus berformat .tex.', 'error');
      if (f.size > MAX) return toast('Ukuran berkas maksimum 1 MB.', 'error');
      const data = { tujuan: F.tujuan.get(), kode_tujuan: F.kode_tujuan.get(), jenis_surat: F.jenis_surat.get(), perihal: F.perihal.get(), jumlah: Number(jml.value) };
      if (dep) data.departemen = dep.get();
      try {
        const data_base64 = await readB64(f);
        await portalCall('portalCreateSurat', { data, file: { filename: f.name, data_base64 } });
        toast('Pengajuan terkirim. Menunggu persetujuan.', 'success'); close(); await show('order');
      } catch (e) { if (e && (e.code === 'VALIDATION_ERROR' || e.code === 'PAYLOAD_TOO_LARGE' || e.code === 'FORBIDDEN')) toast(e.message, 'error', 9000); else await handleError(e); }
    });
    dialog({ title: 'Ajukan nomor surat', body: form, actions: [{ label: 'Batal', kind: 'ghost', onClick: (c) => c() }, { label: 'Kirim pengajuan', kind: 'primary', onClick: (c, b) => submit(b, c) }] });
  }

  function decide(it, keputusan) {
    const note = makeField({ key: 'catatan', label: keputusan === 'TOLAK' ? 'Alasan penolakan *' : 'Catatan (opsional)', type: 'textarea', max: 500, rows: 3 });
    const urut = keputusan === 'SETUJU' ? makeField({ key: 'urut', label: 'Nomor urut manual (opsional)', type: 'text', max: 6, hint: 'Kosongkan agar otomatis melanjutkan nomor terakhir.' }) : null;
    dialog({ title: (keputusan === 'SETUJU' ? 'Setujui & beri nomor: ' : 'Tolak: ') + it.perihal,
      body: h('div', null, h('p', { class: 'muted', text: it.jenis_surat + ' · ' + it.kode_tujuan + ' · ' + label('departemen', it.departemen) + ' · ke ' + it.tujuan }), urut ? urut.el : null, note.el),
      actions: [{ label: 'Batal', kind: 'ghost', onClick: (c) => c() }, { label: keputusan === 'SETUJU' ? 'Setujui' : 'Tolak', kind: keputusan === 'SETUJU' ? 'primary' : 'danger', onClick: (c, b) => busy(b, async () => {
        const payload = { id: it.id, keputusan, catatan: note.get() }; const u = urut ? String(urut.get()).trim() : ''; if (u) payload.urut = Number(u);
        try { const r = await portalCall('portalDecideSurat', payload); toast(keputusan === 'SETUJU' ? 'Nomor: ' + r.nomor_surat + (r.jumlah > 1 ? ' s.d. ' + r.nomor_akhir : '') : 'Ditolak.', 'success', 8000); c(); await show('order'); }
        catch (e) { if (e && ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND'].includes(e.code)) toast(e.message, 'error', 9000); else await handleError(e); }
      }) }] });
  }
  async function approveAll(items) {
    const pend = items.filter((x) => x.status === 'PENGAJUAN'); if (!pend.length) return toast('Tidak ada pengajuan yang menunggu.', 'info');
    const total = pend.reduce((a, x) => a + (x.jumlah || 1), 0);
    if (!(await confirmDialog({ title: 'Setujui semua pengajuan?', message: pend.length + ' pengajuan (' + total + ' nomor) akan langsung diberi nomor berurutan sesuai waktu pengajuan dan dirilis. Tindakan ini tidak dapat dibatalkan.', confirmText: 'Setujui semua' }))) return;
    const skip = [], gagal = []; let ok = 0, guard = 0;
    toast('Memproses…', 'info', 4000);
    try {
      for (;;) {
        const r = await portalCall('portalApproveAllSurat', skip.length ? { lewati: skip } : {});
        ok += r.disetujui; r.gagal.forEach((g) => { gagal.push(g); skip.push(g.id); });
        if (!r.sisa || (!r.disetujui && !r.gagal.length) || ++guard > 40) break;
        toast('Diproses ' + ok + ' · sisa ' + r.sisa + '…', 'info', 3000);
      }
    } catch (e) { await handleError(e); }
    toast(ok + ' pengajuan disetujui' + (gagal.length ? ', ' + gagal.length + ' gagal: ' + gagal.map((g) => g.perihal + ' (' + g.pesan + ')').join('; ') : '.'), gagal.length ? 'error' : 'success', gagal.length ? 15000 : 7000);
    await show('order');
  }
  async function cancel(it) {
    if (!(await confirmDialog({ title: 'Batalkan pengajuan?', message: it.perihal, confirmText: 'Batalkan pengajuan', danger: true }))) return;
    try { await portalCall('portalCancelSurat', { id: it.id }); toast('Pengajuan dibatalkan.', 'success'); await show('order'); } catch (e) { await handleError(e); }
  }

  function row(it) {
    const st = STATUS[it.status] || [it.status, ''];
    const acts = [];
    if (it.status === 'DISETUJUI') acts.push(h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: '⬇ Unduh .tex bernomor', onclick: () => download(it, 'hasil') }));
    acts.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Unduh asli', onclick: () => download(it, 'asli') }));
    if (mgr && it.status === 'PENGAJUAN') acts.unshift(h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: 'Setujui', onclick: () => decide(it, 'SETUJU') }), h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Tolak', onclick: () => decide(it, 'TOLAK') }));
    if (it.mine && it.status === 'PENGAJUAN') acts.push(h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: 'Batalkan', onclick: () => cancel(it) }));
    return h('li', { class: 'ag ag--surat' }, h('div', { class: 'ag__date' }, it.nomor_surat ? h('span', { class: 'nomor', text: it.nomor_surat + (it.jumlah > 1 && it.nomor_akhir ? ' s.d. ' + it.nomor_akhir : '') }) : h('span', { class: 'muted', text: 'Belum bernomor' }), h('small', { text: fmtDate(it.created_at) })),
      h('div', null, h('h4', { text: it.perihal }), h('p', { text: 'Kepada: ' + it.tujuan }), h('p', { text: 'Jenis ' + it.jenis_surat + ' · Kode ' + it.kode_tujuan + ' · ' + label('departemen', it.departemen) + (mgr && it.pemohon ? ' · ' + it.pemohon : '') }),
        it.status === 'DITOLAK' && it.catatan_keputusan ? h('p', { text: 'Alasan penolakan: ' + it.catatan_keputusan }) : null, h('div', { style: 'margin-top:.35rem' }, badge(st[0], st[1]), it.jumlah > 1 ? badge(it.jumlah + ' nomor', 'info') : null)),
      h('div', { class: 'ag__act' }, acts));
  }

  async function show(which) {
    tab = which;
    tabs.replaceChildren(...[h('button', { type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(tab === 'order'), text: 'Pengajuan', onclick: () => show('order') }),
      mgr ? h('button', { type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(tab === 'db'), text: 'Database Nomor', onclick: () => show('db') }) : null].filter(Boolean));
    view.replaceChildren(loadingRows(5));
    try {
      if (!opts) opts = await portalCall('portalGetOptions');
      if (tab === 'order') {
        const r = await portalCall('portalListSurat', {});
        const filt = h('select', { class: 'select', 'aria-label': 'Filter status', style: 'width:auto', onchange: () => draw() },
          [['', 'Semua status'], ['PENGAJUAN', 'Menunggu'], ['DISETUJUI', 'Disetujui'], ['DITOLAK', 'Ditolak']].map((o) => h('option', { value: o[0], text: o[1] })));
        const host = h('div');
        const draw = () => { const l = r.items.filter((x) => !filt.value || x.status === filt.value); host.replaceChildren(l.length ? h('ul', { class: 'agenda' }, l.map(row)) : h('div', { class: 'empty', text: 'Belum ada pengajuan.' })); };
        view.replaceChildren(h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, h('h2', { text: mgr ? 'Pengajuan nomor surat' : 'Pengajuan saya' }), h('p', { class: 'muted small', text: mgr ? r.items.filter((x) => x.status === 'PENGAJUAN').length + ' pengajuan menunggu keputusan.' : 'Nomor diberikan otomatis oleh pengurus inti setelah pengajuan disetujui.' })), filt,
          mgr && r.items.some((x) => x.status === 'PENGAJUAN') ? h('button', { type: 'button', class: 'btn btn--ghost', id: 'surat-approve-all', text: '✔ Setujui Semua', onclick: () => approveAll(r.items) }) : null,
          h('button', { type: 'button', class: 'btn btn--primary', text: '+ Ajukan nomor surat', onclick: orderForm })), host);
        draw();
      } else {
        const r = await portalCall('portalListNomor', {});
        const q = h('input', { class: 'input', type: 'search', placeholder: 'Cari nomor, perihal, tujuan…', 'aria-label': 'Cari', style: 'max-width:20rem' });
        const body = h('tbody');
        const draw = () => { const k = q.value.toLowerCase(); body.replaceChildren(...r.items.filter((x) => !k || (x.nomor_surat + x.perihal + x.tujuan + x.departemen).toLowerCase().includes(k)).map((x) => h('tr', null,
          h('td', { 'data-label': 'Nomor' }, h('code', { text: x.nomor_surat })), h('td', { 'data-label': 'Tanggal', text: x.tanggal }), h('td', { 'data-label': 'Perihal', text: x.perihal || '—' }), h('td', { 'data-label': 'Tujuan', text: x.tujuan || '—' }), h('td', { 'data-label': 'Sumber' }, badge(x.sumber === 'MANUAL' ? 'Manual' : 'Sistem', x.sumber === 'MANUAL' ? 'warn' : 'ok'))))); };
        q.addEventListener('input', draw);
        view.replaceChildren(h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, h('h2', { text: 'Database nomor surat' }), h('p', { class: 'muted small' }, 'Format: ', h('code', { text: r.format }), ' · ' + r.urut_digit + ' digit · urutan ' + ({ jenis_tahun: 'per jenis & tahun', tahun: 'per tahun', global: 'tunggal' }[r.urut_scope] || r.urut_scope) + '. Ubah di Pengaturan.')),
          q, h('button', { type: 'button', class: 'btn btn--primary', text: '+ Catat nomor manual', onclick: () => manual() })),
          h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, ['Nomor', 'Tanggal', 'Perihal', 'Tujuan', 'Sumber'].map((t) => h('th', { text: t })))), body)));
        draw();
      }
    } catch (e) { view.replaceChildren(stateBox('Gagal memuat.', 'error', () => show(which))); await handleError(e); }
  }

  function manual() {
    const y = new Date().getFullYear();
    const F = {
      jenis_surat: makeField({ key: 'jenis_surat', label: 'Jenis surat', type: 'select', options: sel('jenis_surat') }), kode_tujuan: makeField({ key: 'kode_tujuan', label: 'Kode tujuan', type: 'select', options: sel('kode_tujuan') }),
      departemen: makeField({ key: 'departemen', label: 'Departemen', type: 'select', options: sel('departemen') }), tahun: makeField({ key: 'tahun', label: 'Tahun', type: 'text', max: 4 }),
      urut: makeField({ key: 'urut', label: 'Nomor urut', type: 'text', max: 6 }), tujuan: makeField({ key: 'tujuan', label: 'Tujuan (opsional)', type: 'text', max: 200 }), perihal: makeField({ key: 'perihal', label: 'Perihal (opsional)', type: 'text', max: 300 })
    };
    F.tahun.set(String(y));
    dialog({ title: 'Catat nomor yang sudah terbit', body: h('form', { class: 'form-grid form-grid--single', novalidate: true, onsubmit: (e) => e.preventDefault() }, h('p', { class: 'muted small', text: 'Untuk nomor yang terbit di luar sistem, agar nomor berikutnya melanjutkan urutan.' }), Object.values(F).map((f) => f.el)),
      actions: [{ label: 'Batal', kind: 'ghost', onClick: (c) => c() }, { label: 'Simpan', kind: 'primary', onClick: (c, b) => busy(b, async () => {
        const data = { jenis_surat: F.jenis_surat.get(), kode_tujuan: F.kode_tujuan.get(), departemen: F.departemen.get(), tahun: Number(F.tahun.get()), urut: Number(F.urut.get()), tujuan: F.tujuan.get(), perihal: F.perihal.get() };
        try { const r = await portalCall('portalAddNomor', { data }); toast('Tercatat: ' + r.nomor_surat, 'success', 7000); c(); await show('db'); }
        catch (e) { if (e && ['VALIDATION_ERROR', 'CONFLICT'].includes(e.code)) toast(e.message, 'error', 8000); else await handleError(e); }
      }) }] });
  }

  await show('order');
} });
