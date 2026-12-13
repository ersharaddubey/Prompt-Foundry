import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';

const TABS = [['pending', 'Pending'], ['published', 'Published'], ['rejected', 'Rejected']];
const errMsg = (e) => e.response?.data?.message || e.message;
const btn = 'rounded-lg border border-dark-500 px-3 py-1.5 text-xs text-gray-200 hover:text-white disabled:opacity-50';

function Card({ p, selected, onToggle, onChange, onError }) {
  const [text, setText] = useState(p.promptText);
  const [busy, setBusy] = useState(false);
  const dirty = text !== p.promptText;

  async function act(fn) {
    setBusy(true);
    try { await fn(); onChange(); } catch (e) { onError(errMsg(e)); } finally { setBusy(false); }
  }
  const setStatus = (status) => act(() => api.patch(`/admin/wa-import/prompts/${p._id}`, { status }));
  const save = () => act(() => api.patch(`/admin/wa-import/prompts/${p._id}`, { promptText: text }));
  const del = () => window.confirm('Delete this prompt and its image permanently?') && act(() => api.delete(`/admin/wa-import/prompts/${p._id}`));

  return (
    <div className={`rounded-xl border border-dark-600 bg-dark-800 p-3 space-y-2 ${busy ? 'opacity-60' : ''}`}>
      <label className="flex items-center gap-1 text-xs text-gray-300"><input type="checkbox" checked={selected} onChange={onToggle} /> select</label>
      {p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" className="w-full max-h-64 object-cover rounded-lg" />}
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6}
        className="w-full rounded-lg bg-dark-700 border border-dark-500 px-2 py-1.5 text-xs text-white" />
      <div className="text-xs text-gray-400">
        {p.sourceChannelName || 'channel'} · {p.postedAt ? new Date(p.postedAt).toLocaleDateString() : ''} · ❤ {p.reactionCount}
        {p.sourcePostUrl && <> · <a href={p.sourcePostUrl} target="_blank" rel="noreferrer" className="text-violet-300">original</a></>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {p.status !== 'published' && <button className={btn} onClick={() => setStatus('published')}>Approve</button>}
        {p.status !== 'rejected' && <button className={btn} onClick={() => setStatus('rejected')}>Reject</button>}
        {p.status !== 'pending' && <button className={btn} onClick={() => setStatus('pending')}>Pending</button>}
        {dirty && <button className={btn} onClick={save}>Save text</button>}
        <button className={`${btn} text-red-400`} onClick={del}>Delete</button>
      </div>
    </div>
  );
}

export default function PromptReview() {
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, pageSize: 24, counts: {} });
  const [sel, setSel] = useState(new Set());
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      setErr('');
      setData((await api.get('/admin/wa-import/prompts', { params: { status, page } })).data);
      setSel(new Set());
    } catch (e) { setErr(errMsg(e)); }
  }, [status, page]);
  useEffect(() => { load(); }, [load]);

  const pages = Math.max(Math.ceil(data.total / data.pageSize), 1);
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function bulk(body, ask) {
    if (ask && !window.confirm(ask)) return;
    try { await api.post('/admin/wa-import/prompts/bulk', body); load(); }
    catch (e) { setErr(errMsg(e)); }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        {TABS.map(([k, label]) => (
          <button key={k} className={`${btn} ${status === k ? 'border-violet-500 text-white' : ''}`}
            onClick={() => { setStatus(k); setPage(1); }}>
            {label} ({data.counts[k] ?? 0})
          </button>
        ))}
      </div>

      {status === 'pending' && (
        <div className="flex gap-2 flex-wrap">
          <button className={btn} disabled={!sel.size} onClick={() => bulk({ ids: [...sel], to: 'published' })}>Approve selected ({sel.size})</button>
          <button className={btn} disabled={!sel.size} onClick={() => bulk({ ids: [...sel], to: 'rejected' })}>Reject selected</button>
          <button className={btn} disabled={!data.counts.pending}
            onClick={() => bulk({ all: true, from: 'pending', to: 'published' }, `Approve all ${data.counts.pending} pending prompts?`)}>Approve all pending</button>
        </div>
      )}

      {err && <p className="text-sm text-red-400">{err}</p>}

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        {data.items.map((p) => (
          <Card key={p._id} p={p} selected={sel.has(p._id)} onToggle={() => toggle(p._id)} onChange={load} onError={setErr} />
        ))}
      </div>
      {!data.items.length && !err && <p className="text-sm text-gray-500">Nothing in this tab.</p>}

      <div className="flex items-center gap-3 pt-2 text-sm text-gray-300">
        <button className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
        <span>Page {page} / {pages}</span>
        <button className={btn} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next →</button>
      </div>
    </div>
  );
}
