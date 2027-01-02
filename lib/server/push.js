import { getMessaging } from 'firebase-admin/messaging';

// Sends to many phones and returns the addresses that no longer work.
export const sender = a => async (tokens, m) => {
  const dead = [];
  for (let i = 0; i < tokens.length; i += 500) {
    const part = tokens.slice(i, i + 500), r = await getMessaging(a).sendEachForMulticast({ tokens: part, data: m, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
    r.responses.forEach((x, k) => { if (!x.success) { if (/not-registered|invalid-registration|invalid-argument/.test(x.error?.code || '')) dead.push(part[k]); else console.error('Notification:', x.error?.code, x.error?.message); } });
  }
  return dead;
};
