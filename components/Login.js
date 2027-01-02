'use client';
import { useState } from 'react';
import { RELEASED, VERSION } from '@/lib/version';
import { useApp } from './App';

const WHY = {
  'auth/popup-closed-by-user': 'Sign-in was closed. Please try again.', 'auth/cancelled-popup-request': 'Sign-in was closed. Please try again.',
  'auth/popup-blocked': 'The browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'No internet. Connect and try again.',
  'auth/unauthorized-domain': 'This web address is not allowed in Firebase yet. See step 8 in the README.',
  'auth/operation-not-allowed': 'Google sign-in is not turned on in Firebase yet. See step 1 in the README.',
};
export default function Login() {
  const { store } = useApp(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function signIn() {
    setError(''); setBusy(true);
    try { await store.signIn(); } catch (x) { console.error(x); setError(WHY[x.code] || x.message); }
    setBusy(false);
  }
  return (
    <div className="card" id="login"><h2>Sign in</h2><p>Use the Google account that the owner has added for you.</p>
      <button className="main bigbtn" disabled={busy} onClick={signIn}>{busy ? 'Opening Google…' : 'Sign in with Google'}</button>
      {error && <p className="warn">{error}</p>}<small>P-ROLL version {VERSION}, {RELEASED}</small></div>
  );
}
