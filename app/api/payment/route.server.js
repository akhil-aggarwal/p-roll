import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { handlePayment } from '@/lib/server/payment.mjs';

export const runtime = 'nodejs';
const say = (message, status) => Response.json({ message }, { status });

function app() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing');
  return getApps()[0] || initializeApp({ credential: cert(JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))) });
}

export async function POST(request) {
  let a;
  try { a = app(); } catch (e) { console.error('Payment setup:', e.message); return say('Payments are not set up yet. An owner must finish step 6 in the README.', 503); }
  let who;
  try { who = await getAuth(a).verifyIdToken((request.headers.get('authorization') || '').replace(/^Bearer /, '')); } catch { return say('Please sign in again.', 401); }
  if (!who.email || !who.email_verified) return say('This login is not allowed to enter payments.', 403);
  const body = await request.json().catch(() => null);
  try {
    const { code, answer } = await handlePayment({ db: getFirestore(a), uid: who.uid, email: who.email, body });
    return Response.json(answer, { status: code });
  } catch (e) { console.error('Payment failed:', e); return say('The payment was not saved. Please try again.', 500); }
}
