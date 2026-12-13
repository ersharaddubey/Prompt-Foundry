import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';

const when = (iso) => (iso ? new Date(iso).toLocaleString() : 'never');
const errMsg = (e) => e.response?.data?.message || e.message;

export default function ChannelsManager() {
  const [items, setItems] = useState([]);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try { setItems((await api.get('/admin/wa-import/channels')).data.items); }
    catch (e) { setMsg(errMsg(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setMsg('');
    try { await api.post('/admin/wa-import/channels', { channelUrl: url }); setUrl(''); load(); }
    catch (e) { setMsg(errMsg(e)); }
  }
  async function patch(id, body) {
    try { await api.patch(`/admin/wa-import/channels/${id}`, body); load(); }
    catch (e) { setMsg(errMsg(e)); }
  }
  async function remove(id) {
    if (!window.confirm('Remove channel from list? (imported prompts stay)')) return;
    try { await api.delete(`/admin/wa-import/channels/${id}`); load(); }
    catch (e) { setMsg(errMsg(e)); }
  }
  async function fetchNow(id, full) {
    setBusyId(id); setMsg('');
    try {
      const { data: r } = await api.post(`/admin/wa-import/channels/${id}/fetch`, { full }, { timeout: 300000 });
      setMsg(`Fetched ${r.fetched}, new ${r.imported}, skipped ${r.skippedExisting}, failed ${r.failed.length}`);
      load();
    } catch (e) { setMsg(errMsg(e)); load(); }
    finally { setBusyId(null); }
  }
  async function runAll() {
    setBusyId('all'); setMsg('');
    try {
      const { data: r } = await api.get('/cron/import-channels', { timeout: 300000 });
      setMsg('Auto-fetch ran: ' + JSON.stringify(r.results));
      load();
    } catch (e) { setMsg(errMsg(e)); }
    finally { setBusyId(null); }
  }

  const btn = 'rounded-lg border border-dark-500 px-3 py-1.5 text-xs text-gray-200 hover:text-white disabled:opacity-50';
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-gray-400">
        Channels with “Auto” ON get new posts fetched daily (Vercel Cron). Only posts since the last fetch are requested, which saves Apify credit.
      </p>
      <div className="flex gap-2">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://whatsapp.com/channel/..."
          className="flex-1 rounded-lg bg-dark-700 border border-dark-500 px-3 py-2 text-sm text-white" />
        <button onClick={add} disabled={!url} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Add</button>
      </div>
      <button onClick={runAll} disabled={busyId === 'all'} className={btn}>
        {busyId === 'all' ? 'Running…' : 'Fetch all auto channels now'}
      </button>
      {msg && <p className="text-sm text-gray-200 break-words">{msg}</p>}

      <div className="grid gap-3">
        {items.map((c) => (
          <div key={c._id} className="rounded-xl border border-dark-600 bg-dark-800 p-4 space-y-2">
            <div className="font-semibold text-white">{c.label || '(no name yet)'}</div>
            <div className="text-xs text-gray-400 break-all">{c.channelUrl}</div>
            <div className="text-xs text-gray-300">
              Last fetch: {when(c.lastFetchedAt)}
              {c.lastResult?.error && <span className="text-red-400"> · Error: {c.lastResult.error}</span>}
              {c.lastResult && !c.lastResult.error && <> · new {c.lastResult.imported}, fetched {c.lastResult.fetched}</>}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm text-gray-300">
              <label className="flex items-center gap-1"><input type="checkbox" checked={c.autoFetch} onChange={(e) => patch(c._id, { autoFetch: e.target.checked })} /> Auto</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={c.autoPublish} onChange={(e) => patch(c._id, { autoPublish: e.target.checked })} /> Auto-publish</label>
              <label className="flex items-center gap-1">Max
                <input type="number" defaultValue={c.maxPosts} className="w-20 rounded bg-dark-700 border border-dark-500 px-2 py-1 text-white"
                  onBlur={(e) => Number(e.target.value) !== c.maxPosts && patch(c._id, { maxPosts: e.target.value })} />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={btn} disabled={busyId === c._id} onClick={() => fetchNow(c._id, false)}>{busyId === c._id ? '…' : 'Fetch new posts'}</button>
              <button className={btn} disabled={busyId === c._id} onClick={() => fetchNow(c._id, true)}>Full (30 days)</button>
              <button className={`${btn} text-red-400`} onClick={() => remove(c._id)}>Remove</button>
            </div>
          </div>
        ))}
        {!items.length && <p className="text-sm text-gray-500">No channels yet. Paste a link above and press Add.</p>}
      </div>
    </div>
  );
}
