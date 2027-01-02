import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const say = (message, status) => Response.json({ message }, { status });
export function app() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing');
  return getApps()[0] || initializeApp({ credential: cert(JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))) });
}
// The signed-in person, or null.
export async function who(a, request) {
  try { const w = await getAuth(a).verifyIdToken((request.headers.get('authorization') || '').replace(/^Bearer /, '')); return w.email && w.email_verified ? w : null; } catch { return null; }
}
