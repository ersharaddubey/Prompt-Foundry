import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';

const errMsg = (e) => e.response?.data?.message || e.message;
const btn = 'rounded-lg border border-dark-500 px-3 py-1.5 text-xs text-gray-200 hover:text-white disabled:opacity-50';

export default function PromptStats({ onDone }) {
  const [stats, setStats] = useState(null);
  const [scope, setScope] = useState('uncategorized');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    try { setStats((await api.get('/admin/prompt-tools/stats')).data); }
    catch (e) { setMsg(errMsg(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(apply) {
    setBusy(true); setMsg('');
    try {
      const { data } = await api.post('/admin/prompt-tools/auto-categorize', { apply, scope }, { timeout: 120000 });
      setPreview(data);
      if (apply) {
        setMsg(`Updated ${data.changed} prompts.`);
        await load();
        onDone?.();
      }
    } catch (e) { setMsg(errMsg(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="mb-6 rounded-2xl border border-dark-600 bg-dark-800 p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="text-white">
          <span className="text-2xl font-bold">{stats ? stats.total : '…'}</span>
          <span className="ml-2 text-sm text-gray-400">total prompts</span>
        </div>
        <button className={btn} onClick={load}>Refresh</button>
      </div>

      {stats && (
        <div className="flex flex-wrap gap-2">
          {stats.categories.map((c) => (
            <span key={c.name} title={c.missing ? 'Not in Categories list' : ''}
              className={`rounded-full border px-3 py-1 text-xs ${c.missing ? 'border-amber-500 text-amber-300' : 'border-dark-500 text-gray-200'}`}>
              {c.name} <b className="ml-1 text-white">{c.count}</b>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-dark-600 pt-3">
        <span className="text-sm text-gray-300">Auto-categorize by title:</span>
        <select value={scope} onChange={(e) => { setScope(e.target.value); setPreview(null); }}
          className="rounded-lg bg-dark-700 border border-dark-500 px-2 py-1.5 text-xs text-white">
          <option value="uncategorized">Only uncategorized / default (Social Buzz)</option>
          <option value="all">All prompts (re-categorize everything)</option>
        </select>
        <button className={btn} disabled={busy} onClick={() => run(false)}>{busy ? '…' : 'Preview'}</button>
        <button className={`${btn} border-violet-500`} disabled={busy || !preview || !preview.changed}
          onClick={() => window.confirm(`Update ${preview.changed} prompts?`) && run(true)}>
          Apply{preview ? ` (${preview.changed})` : ''}
        </button>
      </div>

      {msg && <p className="text-sm text-gray-200">{msg}</p>}
      {preview && (
        <div className="text-xs text-gray-300 space-y-1">
          <p>
            Checked {preview.checked} · {preview.applied ? 'changed' : 'will change'} {preview.changed} · already right {preview.unchanged} · no match {preview.unmatched}
          </p>
          {preview.categories.map((c) => (
            <p key={c.name}>
              <b className="text-white">{c.name}</b> {c.isNew && <span className="text-amber-300">(new)</span>}: {c.count}
              {c.samples?.length ? <span className="text-gray-500"> — e.g. {c.samples.join(' | ')}</span> : null}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
