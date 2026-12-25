/** portal/shell.js — kerangka Portal Anggota. bootPortal({ title, current, levels, render(content, ctx) }) */
import { initAuth, getState, signOut, perm, PERM_LABEL } from './auth.js';
import { friendlyError } from '../api.js';
import { h } from '../components.js';
import { toast, stateBox } from '../admin/ui.js';

export const NAV = [
  ['home.html', 'Beranda', null, 'home'], ['adart.html', 'AD/ART', null, 'adart'], ['kalender.html', 'Kalender Program Kerja', null, 'kalender'], ['surat.html', 'Nomor Surat', ['PERM1', 'PERM2'], 'surat'], ['buat-surat.html', 'Buat Surat', null, 'buat'],
  ['pengaturan.html', 'Pengaturan', ['PERM1'], 'pengaturan']
];

/** Galat standar: sesi tidak sah => keluar ke login; lainnya => toast. */
export async function handleError(e, fallback) {
  const c = e && e.code;
  if (c === 'UNAUTHENTICATED' || c === 'USER_INACTIVE' || c === 'TOKEN_EXPIRED') {
    toast(friendlyError(e), 'error');
    try { await signOut(); } catch (x) { /* abaikan */ }
    location.replace('index.html'); return;
  }
  toast(friendlyError(e) || fallback || 'Terjadi kesalahan.', 'error');
}

export async function bootPortal(o) {
  const root = document.getElementById('app');
  root.replaceChildren(h('div', { class: 'screen' }, h('p', { class: 'muted', text: 'Memuat…' })));
  let s;
  try { s = await initAuth(); } catch (e) { root.replaceChildren(h('div', { class: 'screen' }, stateBox(e.message || 'Gagal memuat.', 'error'))); document.body.dataset.ready = 'error'; return; }
  if (!s.signedIn) { location.replace('index.html'); return; }
  const user = getState().user;
  if (o.levels && o.levels.indexOf(perm()) < 0) {
    root.replaceChildren(h('div', { class: 'screen' }, h('div', { class: 'login-card' }, h('h1', { text: 'Akses ditolak' }), h('p', { text: 'Level akses Anda tidak mencakup halaman ini.' }), h('a', { class: 'btn btn--primary', href: 'home.html', text: 'Ke beranda' }))));
    document.body.dataset.ready = 'denied'; return;
  }
  const shell = h('div', { class: 'shell' });
  const links = NAV.filter((n) => !n[2] || n[2].indexOf(perm()) >= 0).map((n) => h('a', { class: 'side__link', href: n[0], 'aria-current': n[3] === o.current ? 'page' : null, text: n[1] }));
  const side = h('aside', { class: 'side', id: 'side' }, h('div', { class: 'side__brand' }, h('span', { class: 'logo-mark', text: 'Σ' }), h('span', { text: 'Portal HIMATIKA' })),
    h('nav', { class: 'side__nav', 'aria-label': 'Menu portal' }, links),
    h('div', { class: 'side__foot' }, h('a', { href: '../index.html', text: '← Website HIMATIKA' })));
  const menu = h('button', { class: 'menu-btn', type: 'button', 'aria-label': 'Buka menu', 'aria-controls': 'side', text: '☰', onclick: () => shell.classList.toggle('is-open') });
  const top = h('header', { class: 'top' }, menu, h('h1', { class: 'top__title', text: o.title }),
    h('div', { class: 'top__user' }, h('span', { class: 'top__email', text: (user.nama || user.email) + ' · ' + (PERM_LABEL[user.perm] || user.perm) }),
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', text: 'Keluar', onclick: async () => { await signOut(); location.replace('index.html'); } })));
  const content = h('main', { class: 'content', id: 'main', tabindex: '-1' });
  shell.append(side, h('div', { class: 'scrim', onclick: () => shell.classList.remove('is-open') }), h('div', { class: 'main-col' }, top, content));
  root.replaceChildren(shell);
  try { await o.render(content, { user: user }); }
  catch (e) { content.replaceChildren(stateBox('Terjadi kesalahan saat memuat halaman.', 'error')); await handleError(e); }
  document.body.dataset.ready = '1';
}
