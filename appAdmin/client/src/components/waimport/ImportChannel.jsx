import { useState } from 'react';
import api from '../../api/axios';

export default function ImportChannel() {
  const [channelUrl, setChannelUrl] = useState('');
  const [maxPosts, setMaxPosts] = useState(50);
  const [autoPublish, setAutoPublish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function run() {
    setBusy(true); setError(''); setResult(null);
    try {
      const { data } = await api.post('/admin/wa-import/import-channel', { channelUrl, maxPosts, autoPublish }, { timeout: 300000 });
      setResult(data);
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    } finally { setBusy(false); }
  }

  const input = 'w-full rounded-lg bg-dark-700 border border-dark-500 px-3 py-2 text-sm text-white';
  return (
    <div className="max-w-xl rounded-2xl border border-dark-600 bg-dark-800 p-5 space-y-3">
      <h2 className="text-lg font-semibold text-white">One-time import</h2>
      <input className={input} placeholder="https://whatsapp.com/channel/..." value={channelUrl} onChange={(e) => setChannelUrl(e.target.value)} />
      <label className="block text-sm text-gray-300">Max posts (1–500)
        <input className={`${input} mt-1`} type="number" value={maxPosts} onChange={(e) => setMaxPosts(e.target.value)} />
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-300">
        <input type="checkbox" checked={autoPublish} onChange={(e) => setAutoPublish(e.target.checked)} /> Publish directly (otherwise pending review)
      </label>
      <button onClick={run} disabled={busy || !channelUrl} className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? 'Importing… (1–2 min)' : 'Import'}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {result && (
        <pre className="text-xs text-gray-200 bg-dark-700 rounded-lg p-3 overflow-auto">
{`Fetched: ${result.fetched}
Prompt-type posts: ${result.candidates}
Newly imported: ${result.imported}
Already existed (skipped): ${result.skippedExisting}
Failed: ${result.failed.length}${result.failed.length ? '\n' + JSON.stringify(result.failed, null, 2) : ''}`}
        </pre>
      )}
      <p className="text-xs text-gray-500">For daily auto-import, add the channel in the “Channels / Auto-fetch” tab.</p>
    </div>
  );
}
