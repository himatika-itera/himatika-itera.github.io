/**
 * portal/auth.js — login Portal Anggota. Sama dengan admin (Firebase Email/Password -> token aplikasi dari server),
 * tetapi memakai aksi portal* dan token berjenis 'portal'. Level (PERM1/2/3) SELALU dari respons server.
 */
import { makeAuth } from '../auth.js';

const A = makeAuth({ storageKey: 'himatika:portal', sessionAction: 'portalCreateSession', profileAction: 'portalGetProfile', logoutAction: 'portalLogout' });
export const { initAuth, signIn, signOut, getState } = A;

export const PERM_LABEL = { PERM1: 'Pengurus Inti', PERM2: '(Kepala/Sekretaris/Kepala Sub) Departemen', PERM3: 'Badan Pengurus Harian' };
/** Kenyamanan UI saja; server memeriksa ulang setiap aksi. */
export function perm() { const s = getState(); return s.user ? s.user.perm : ''; }
export function is(...levels) { return levels.indexOf(perm()) >= 0; }
