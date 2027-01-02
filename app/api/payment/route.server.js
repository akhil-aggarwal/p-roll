import { getFirestore } from 'firebase-admin/firestore';
import { app, say, who } from '@/lib/server/admin';
import { handleNotify } from '@/lib/server/notify.mjs';
import { handlePayment } from '@/lib/server/payment.mjs';
import { sender } from '@/lib/server/push';

export const runtime = 'nodejs';
export async function POST(request) {
  let a;
  try { a = app(); } catch (e) { console.error('Payment setup:', e.message); return say('Payments are not set up yet. An owner must finish step 6 in the README.', 503); }
  const w = await who(a, request);
  if (!w) return say('Please sign in again.', 401);
  const body = await request.json().catch(() => null), db = getFirestore(a);
  try {
    const { code, answer } = await handlePayment({ db, uid: w.uid, email: w.email, body });
    // A notification that fails must never make the request look unsaved.
    if (answer.status === 'requested') await handleNotify({ db, send: sender(a), uid: w.uid, body: { kind: 'requests', id: body.key } }).catch(e => console.error('Notification failed:', e));
    return Response.json(answer, { status: code });
  } catch (e) { console.error('Payment failed:', e); return say('The payment was not saved. Please try again.', 500); }
}
