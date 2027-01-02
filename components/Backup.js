'use client';
import { useState } from 'react';
import { saveFile, today, when } from '@/lib/format';
import { useApp } from './App';
import { Icon } from './icons';

const ALL = ['staff', 'contacts', 'private', 'esi', 'pay', 'items', 'itemRates', 'offpay', 'offwork', 'fixes', 'settings', 'attendance', 'history', 'payments', 'requests', 'warnings', 'locks', 'slips', 'opening', 'remarks', 'paylog', 'permlog', 'roles', 'users'];
export default function Backup() {
  const { store, cfg, batch, toast } = useApp(), [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const data = {}; for (const c of ALL) data[c] = await store.all(c);
      await saveFile(`p-roll-backup-${today()}.json`, JSON.stringify({ app: 'P-ROLL', made: new Date().toISOString(), data }, null, 1));
      batch([['settings', 'main', { backupAt: new Date().toISOString() }, 'merge']]); toast('Backup saved. Keep it safe: it holds ID and bank details.');
    } catch (e) { console.error(e); toast('Backup not saved: ' + (e.message || e.code)); }
    setBusy(false);
  }
  return <button disabled={busy} onClick={save}><Icon name="sheet" /><span><b>{busy ? 'Preparing…' : 'Download backup'}</b><small>{cfg.backupAt ? `Last one: ${when(cfg.backupAt)}` : 'Everything in one file. Do this once a month'}</small></span></button>;
}
