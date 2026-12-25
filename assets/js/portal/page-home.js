import { bootPortal } from './shell.js';
import { portalCall } from './api.js';
import { h } from '../components.js';
import { badge } from '../admin/ui.js';
import { PERM_LABEL, is } from './auth.js';

const CARDS = [
  { href: 'adart.html', icon: '📜', title: 'AD/ART', desc: 'Anggaran Dasar dan Anggaran Rumah Tangga himpunan.' },
  { href: 'kalender.html', icon: '🗓️', title: 'Kalender Program Kerja', desc: 'Jadwal program kerja satu periode kabinet.' },
  { href: 'surat.html', icon: '✉️', title: 'Order Nomor Surat', desc: 'Ajukan nomor surat; nomor otomatis tertulis di dokumen.', levels: ['PERM1', 'PERM2'] },
  { soon: true, icon: '💰', title: 'Uang Kas', desc: 'Pembayaran dan persentase kas anggota.' },
  { href: 'buat-surat.html', icon: '📝', title: 'Buat Surat', desc: '14 templat surat himpunan; unduh .tex atau PDF.' },
  { href: 'pengaturan.html', icon: '⚙️', title: 'Pengaturan Portal', desc: 'Departemen, kode tujuan, jenis surat, kabinet.', levels: ['PERM1'] }
];

bootPortal({ title: 'Beranda', current: 'home', async render(content, { user }) {
  const p = await portalCall('portalGetProfile');
  const per = p.periode || {};
  content.replaceChildren(
    h('section', { class: 'hello' }, h('div', null, h('h2', { text: 'Halo, ' + (user.nama || user.email) + '!' }),
      h('p', { text: 'Periode ' + (per.tahun || '') + (per.kabinet ? ' · ' + per.kabinet : '') + (user.departemen ? ' · Departemen ' + user.departemen : '') })), badge(PERM_LABEL[user.perm] || user.perm, 'ok')),
    h('div', { class: 'cards' }, CARDS.filter((c) => !c.levels || is(...c.levels)).map((c) => {
      const inner = [h('span', { class: 'fcard__icon', 'aria-hidden': 'true', text: c.icon }), h('h3', { text: c.title }), h('p', { text: c.desc }), c.soon ? badge('Segera hadir', 'warn') : null];
      return c.soon ? h('div', { class: 'fcard fcard--soon', 'aria-disabled': 'true' }, inner) : h('a', { class: 'fcard', href: c.href }, inner);
    })));
} });
