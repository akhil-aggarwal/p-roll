import { getFirestore } from 'firebase-admin/firestore';
import { app, say, who } from '@/lib/server/admin';
import { handleNotify } from '@/lib/server/notify.mjs';
import { sender } from '@/lib/server/push';

export const runtime = 'nodejs';
export async function POST(request) {
  let a;
  try { a = app(); } catch (e) { console.error('Setup:', e.message); return say('Notifications are not set up yet.', 503); }
  const w = await who(a, request);
  if (!w) return say('Please sign in again.', 401);
  try {
    const { code, ...answer } = await handleNotify({ db: getFirestore(a), send: sender(a), uid: w.uid, body: await request.json().catch(() => null) });
    return Response.json(answer, { status: code });
  } catch (e) { console.error('Notification failed:', e); return say('The notification was not sent.', 500); }
}
