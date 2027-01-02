'use client';
import { useEffect, useState } from 'react';
import { isTrial } from '@/lib/store';

// Keeps the app's files on this device, so it opens without internet.
export default function Offline() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const f = () => setOff(!navigator.onLine); f(); addEventListener('online', f); addEventListener('offline', f);
    if (!isTrial && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(e => console.error('Offline copy:', e));
      const send = () => navigator.onLine && navigator.serviceWorker.ready.then(r => r.active?.postMessage({ files: [...performance.getEntriesByType('resource').map(x => x.name), ...[...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(x => x.src || x.href)] }));
      const t = [3000, 20000].map(ms => setTimeout(send, ms));
      return () => { t.forEach(clearTimeout); removeEventListener('online', f); removeEventListener('offline', f); };
    }
    return () => { removeEventListener('online', f); removeEventListener('offline', f); };
  }, []);
  return off && <p className="offline" role="status">No internet. Attendance is saved on this device and sent later.</p>;
}
