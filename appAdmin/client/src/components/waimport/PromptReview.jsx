import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';

const TABS = [['published', 'Live in app'], ['pending', 'AI check baaki'], ['rejected', 'Removed']];
const errMsg = (e) => e.response?.data?.message || e.message;
const btn = 'rounded-lg border border-dark-500 px-3 py-2 text-xs text-gray-200 hover:text-white disabled:opacity-50';

function Card({ p, selected, onToggle, onChange, onError }) {
  const [text, setText] = useState(p.promptText || '');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const dirty = text !== (p.promptText || '');

  async function act(fn) {
    setBusy(true);
    try { await fn(); onChange(); } catch (e) { onError(errMsg(e)); } finally { setBusy(false); }
  }
  const setStatus = (status) => act(() => api.patch(`/admin/wa-import/prompts/${p._id}`, { status }));
  const save = () => act(() => api.patch(`/admin/wa-import/prompts/${p._id}`, { promptText: text }));
  const del = () => window.confirm('Delete this prompt and its image permanently?') && act(() => api.delete(`/admin/wa-import/prompts/${p._id}`));

  return (
    <article className={`overflow-hidden rounded-xl border bg-dark-800 ${selected ? 'border-violet-400 ring-2 ring-violet-500/30' : 'border-dark-600'} ${busy ? 'opacity-60' : ''}`}>
      <div className="relative">
        <label className="absolute left-2 top-2 z-10 rounded-md bg-black/70 p-1.5">
          <input type="checkbox" aria-label="Select prompt" checked={selected} onChange={onToggle} />
        </label>
        {p.imageUrl ? <button type="button" onClick={() => setPreview(true)} className="block w-full"><img src={p.imageUrl} alt="Prompt" loading="lazy" className="w-full aspect-[3/4] object-cover" /></button> : <div className="aspect-[3/4] bg-dark-700 flex items-center justify-center text-gray-500 text-xs">No image</div>}
      </div>
      <div className="p-3 space-y-2">
        {p.status === 'rejected' && p.aiReason && <p className="text-[11px] text-amber-300">AI: {p.aiReason}</p>}
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4}
          className="w-full rounded-lg bg-dark-700 border border-dark-500 px-2 py-1.5 text-xs text-white" />
        <div className="text-[11px] text-gray-400">
          {p.sourceChannelName || 'channel'} · {p.postedAt ? new Date(p.postedAt).toLocaleDateString() : ''} · ❤ {p.reactionCount || 0}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {p.status !== 'published' && <button className={btn} onClick={() => setStatus('published')}>Restore</button>}
          {p.status !== 'rejected' && <button className={btn} onClick={() => setStatus('rejected')}>Remove from app</button>}
          {dirty && <button className={btn} onClick={save}>Save text</button>}
          <button className={`${btn} text-red-400`} onClick={del}>Delete</button>
          {p.sourcePostUrl && <a href={p.sourcePostUrl} target="_blank" rel="noreferrer" className={btn}>Original</a>}
        </div>
      </div>
      {preview && (
        <div className="fixed inset-0 z-[70] bg-black/80 p-4 flex items-center justify-center" onClick={() => setPreview(false)}>
          <div className="w-full max-w-3xl max-h-[90vh] overflow-auto rounded-2xl border border-dark-500 bg-dark-800 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3"><span className="text-sm font-semibold text-white">Prompt preview</span><button className={btn} onClick={() => setPreview(false)}>Close ✕</button></div>
            {p.imageUrl && <img src={p.imageUrl} alt="Prompt preview" className="max-h-[55vh] w-full object-contain rounded-xl bg-dark-900" />}
            <p className="mt-3 text-sm text-gray-200 whitespace-pre-wrap">{text}</p>
            <div className="flex gap-2 mt-4"><button className={btn} onClick={onToggle}>{selected ? 'Deselect' : 'Select prompt'}</button><button className={`${btn} text-red-400`} onClick={del}>Delete prompt</button></div>
          </div>
        </div>
      )}
    </article>
  );
}

export default function PromptReview() {
  const [status, setStatus] = useState('published');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, pageSize: 100, counts: {} });
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [sel, setSel] = useState(new Set());
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [scan, setScan] = useState('');
  const [scanning, setScanning] = useState(false);

  const load = useCallback(async (reset = false) => {
    try {
      setLoading(true); setErr('');
      const nextPage = reset ? 1 : page;
      const result = (await api.get('/admin/wa-import/prompts', { params: { status, page: nextPage } })).data;
      setData((current) => ({ ...result, items: reset ? result.items : [...current.items, ...result.items] }));
      setSel(new Set());
    } catch (e) { setErr(errMsg(e)); }
    finally { setLoading(false); }
  }, [status, page]);

  useEffect(() => { setPage(1); setSel(new Set()); }, [status]);
  useEffect(() => { load(true); }, [status]);

  useEffect(() => {
    api.get('/categories').then(({ data: rows }) => setCategories(rows || [])).catch(() => {});
  }, []);

  const toggle = (id) => setSel((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else if (next.size < 500) next.add(id); else { setErr('Ek baar mein maximum 500 prompts select kar sakte hain.'); } return next; });
  const visibleIds = data.items.map((p) => p._id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => sel.has(id));
  const toggleAll = () => setSel((current) => {
    const next = new Set(current);
    if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
    else visibleIds.forEach((id) => { if (next.size < 500) next.add(id); });
    return next;
  });

  async function bulk(body, ask) {
    if (!sel.size) return;
    if (ask && !window.confirm(ask)) return;
    try {
      await api.post('/admin/wa-import/prompts/bulk', body);
      setSel(new Set()); setPage(1); await load(true);
    } catch (e) { setErr(errMsg(e)); }
  }
  async function bulkDelete() {
    if (!sel.size || !window.confirm(`Permanently delete ${sel.size} selected prompts and their images?`)) return;
    try {
      await api.post('/admin/wa-import/prompts/bulk-delete', { ids: [...sel] });
      setSel(new Set()); setPage(1); await load(true);
    } catch (e) { setErr(errMsg(e)); }
  }
  async function bulkCategory() {
    if (!sel.size || !category) return;
    try {
      const { data: result } = await api.post('/admin/wa-import/prompts/bulk-category', { ids: [...sel], category });
      setErr(`Category assigned to ${result.modified || 0} live prompts.`);
      setSel(new Set());
    } catch (e) { setErr(errMsg(e)); }
  }

  async function runFilter() {
    if (!window.confirm(`${data.unchecked} posts ko AI se check karein? Junk posts app se hat jayenge (Removed tab me rahenge).`)) return;
    let kept = 0, removed = 0, retry = true;
    setScanning(true); setErr('');
    try {
      for (;;) {
        const { data: r } = await api.post('/admin/wa-import/ai-filter', { retry });
        retry = false;
        kept += r.kept; removed += r.removed;
        setScan(`Rakhe: ${kept} · Hataye: ${removed} · Baaki: ${r.remaining}`);
        if (!r.remaining || !r.processed) {
          if (r.failed) setErr('Kuch posts check nahi ho paaye. Server logs dekhein aur dobara chalayein.');
          break;
        }
      }
    } catch (e) { setErr(errMsg(e)); }
    finally { setScanning(false); setPage(1); await load(true); }
  }

  const canLoadMore = data.items.length < data.total;
  async function loadMore() {
    if (loading || !canLoadMore) return;
    const nextPage = page + 1;
    try {
      setLoading(true);
      const result = (await api.get('/admin/wa-import/prompts', { params: { status, page: nextPage } })).data;
      setData((current) => ({ ...result, items: [...current.items, ...result.items] }));
      setPage(nextPage);
    } catch (e) { setErr(errMsg(e)); }
    finally { setLoading(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap">
        {TABS.map(([key, label]) => (
          <button key={key} className={`${btn} ${status === key ? 'border-violet-500 text-white' : ''}`}
            onClick={() => setStatus(key)}>{label} ({data.counts[key] ?? 0})</button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dark-600 bg-dark-800 p-3">
        <label className="flex items-center gap-2 text-xs text-gray-300 mr-auto">
          <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} /> Select all loaded ({data.items.length})
        </label>
        <span className="text-xs text-gray-400">{sel.size} selected</span>
        {status === 'published' && <>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg bg-dark-900 border border-dark-600 px-2 py-2 text-xs text-white">
            <option value="">Choose category…</option>
            {categories.map((c) => <option key={c._id} value={c.name}>{c.name}</option>)}
          </select>
          <button className={btn} disabled={!sel.size || !category} onClick={bulkCategory}>Assign category</button>
          <button className={btn} disabled={!sel.size} onClick={() => bulk({ ids: [...sel], to: 'rejected' })}>Remove selected from app</button>
        </>}
        <button className={`${btn} text-red-400`} disabled={!sel.size} onClick={bulkDelete}>Delete selected</button>
      </div>

      {data.aiEnabled && (
        <div className="flex flex-wrap items-center gap-3">
          <button className={btn} disabled={scanning || !data.unchecked} onClick={runFilter}>
            {scanning ? 'AI check chal raha hai…' : `AI filter chalao (${data.unchecked || 0})`}
          </button>
          {scan && <span className="text-xs text-gray-300">{scan}</span>}
        </div>
      )}

      {err && <p className="text-sm text-red-400">{err}</p>}
      {loading && !data.items.length ? <p className="py-10 text-center text-gray-400">Loading prompts…</p> : (
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {data.items.map((p) => <Card key={p._id} p={p} selected={sel.has(p._id)} onToggle={() => toggle(p._id)} onChange={() => { setPage(1); load(true); }} onError={setErr} />)}
        </div>
      )}
      {!data.items.length && !loading && !err && <p className="text-sm text-gray-500">Nothing in this tab.</p>}
      <div className="flex items-center justify-between gap-3 pt-2 text-sm text-gray-300">
        <span>Showing {data.items.length} of {data.total}</span>
        {canLoadMore && <button className={btn} disabled={loading} onClick={loadMore}>{loading ? 'Loading…' : 'Load More (100)'}</button>}
      </div>
    </div>
  );
}
