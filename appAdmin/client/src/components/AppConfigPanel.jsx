import { useEffect, useMemo, useState } from 'react';
import { Save, Eye, Rocket, RotateCcw, RefreshCw } from 'lucide-react';
import api from '../api/axios';

const GROUPS = [
  { id: 'theme', label: 'Theme & Branding', description: 'Brand colors, radius, spacing and font scale.' },
  { id: 'copy', label: 'Copy & Text', description: 'App labels, headings, placeholders and button text.' },
  { id: 'banners', label: 'Banners & Popups', description: 'Announcement and promotion banner content and schedules.' },
  { id: 'screens', label: 'Home & Screen Layouts', description: 'Ordered sections, visibility, data sources and layout variants.' },
  { id: 'navigation', label: 'Navigation & Tabs', description: 'Bottom tabs and drawer navigation visibility and order.' },
  { id: 'features', label: 'Feature Flags', description: 'Turn app modules on or off without a binary update.' },
  { id: 'businessGame', label: 'Business Game Rules', description: 'Business Game settings and remotely editable copy.' },
  { id: 'maintenance', label: 'Maintenance', description: 'Maintenance mode and the message shown to users.' }
];
const pretty = (value) => JSON.stringify(value ?? {}, null, 2);
const parse = (value) => JSON.parse(value);

export default function AppConfigPanel() {
  const [published, setPublished] = useState(null);
  const [draft, setDraft] = useState(null);
  const [history, setHistory] = useState([]);
  const [group, setGroup] = useState('theme');
  const [raw, setRaw] = useState('{}');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/app-config/admin');
      setPublished(data.published);
      setDraft(data.draft);
      setHistory(data.history || []);
      setRaw(pretty(data.draft?.[group]));
      setMessage('');
    } catch (e) { setMessage(e.response?.data?.message || 'Could not load AppConfig.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (draft) setRaw(pretty(draft[group])); }, [group, draft]);

  const updateDraftLocal = (value) => {
    setRaw(value);
    try {
      const parsed = parse(value);
      setDraft((current) => ({ ...current, [group]: parsed }));
    } catch (_) {}
  };

  const saveDraft = async () => {
    setBusy(true); setMessage('');
    try {
      let next;
      try { next = { ...draft, [group]: parse(raw) }; }
      catch (_) { throw new Error('Invalid JSON in ' + group + '. Fix it before saving.'); }
      const { data } = await api.put('/app-config/admin/draft', { draft: next });
      setDraft(data.draft); setRaw(pretty(data.draft[group]));
      setMessage('Draft saved. Published app is unchanged.');
    } catch (e) { setMessage(e.response?.data?.message || e.message || 'Draft save failed.'); }
    finally { setBusy(false); }
  };

  const publish = async () => {
    if (!window.confirm('Publish this draft to all app users?')) return;
    setBusy(true); setMessage('');
    try {
      const { data } = await api.post('/app-config/admin/publish');
      setPublished(data.published); setDraft(data.published); setHistory(data.history || []);
      setRaw(pretty(data.published[group])); setPreview(false);
      setMessage('Published live. App clients will fetch the new config.');
    } catch (e) { setMessage(e.response?.data?.message || 'Publish failed.'); }
    finally { setBusy(false); }
  };

  const rollback = async () => {
    if (!window.confirm('Roll back to the previous published configuration?')) return;
    setBusy(true); setMessage('');
    try {
      const { data } = await api.post('/app-config/admin/rollback');
      setPublished(data.published); setDraft(data.published); setHistory(data.history || []);
      setRaw(pretty(data.published[group])); setPreview(false);
      setMessage('Previous configuration restored and published.');
    } catch (e) { setMessage(e.response?.data?.message || 'Rollback failed.'); }
    finally { setBusy(false); }
  };

  const selected = GROUPS.find((x) => x.id === group);
  if (loading) return <div className="py-16 text-center text-gray-400">Loading AppConfig…</div>;

  return (
    <section className="space-y-5 text-white">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-semibold">Unified AppConfig</h2><p className="mt-1 text-sm text-gray-400">One schema controls app theme, copy, banners, screens, navigation and feature flags.</p></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setPreview((v) => !v)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-dark-600 px-3 text-sm"><Eye size={16}/>{preview ? 'Close preview' : 'Preview draft'}</button>
          <button disabled={busy} onClick={saveDraft} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-dark-700 px-3 text-sm disabled:opacity-50"><Save size={16}/>Save draft</button>
          <button disabled={busy} onClick={publish} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-violet-600 px-3 text-sm font-semibold disabled:opacity-50"><Rocket size={16}/>Publish live</button>
          <button disabled={busy || !history.length} onClick={rollback} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-700 px-3 text-sm disabled:opacity-40"><RotateCcw size={16}/>Rollback</button>
        </div>
      </header>
      {message && <div role="status" className="rounded-lg border border-dark-600 bg-dark-800 p-3 text-sm text-gray-200">{message}</div>}
      <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav className="space-y-1 rounded-xl border border-dark-600 bg-dark-800 p-2">
          {GROUPS.map((item) => <button key={item.id} onClick={() => setGroup(item.id)} className={`w-full rounded-lg px-3 py-3 text-left text-sm ${group === item.id ? 'bg-violet-600/20 text-violet-200 font-semibold' : 'text-gray-300 hover:bg-dark-700'}`}>{item.label}</button>)}
        </nav>
        <div className="min-w-0 rounded-xl border border-dark-600 bg-dark-800 p-4">
          <div className="mb-3"><h3 className="font-semibold">{selected.label}</h3><p className="mt-1 text-sm text-gray-400">{selected.description}</p></div>
          <label className="mb-2 block text-xs text-gray-400">JSON editor — edit values, section order, visible flags and banner schedules</label>
          <textarea spellCheck="false" value={raw} onChange={(e) => updateDraftLocal(e.target.value)} className="min-h-[420px] w-full rounded-lg border border-dark-600 bg-dark-950 p-3 font-mono text-xs leading-6 text-gray-100 outline-none focus:border-violet-500"/>
          {preview && <div className="mt-4 rounded-lg border border-violet-500/40 bg-dark-900 p-3"><div className="mb-2 text-xs font-semibold uppercase tracking-wide text-violet-300">Draft preview · {selected.label}</div><pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs text-gray-300">{pretty(draft?.[group])}</pre></div>}
        </div>
      </div>
      <div className="rounded-xl border border-dark-600 bg-dark-800 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Live version</h3><p className="text-xs text-gray-400">Published version {published?.version || 1}</p></div><button onClick={load} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-dark-700 px-3 text-xs"><RefreshCw size={14}/>Refresh</button></div>
        <div className="mt-3 flex flex-wrap gap-2">{GROUPS.map((item) => <span key={item.id} className="rounded-md bg-dark-900 px-2 py-1 text-xs text-gray-300">{item.label}: {published?.[item.id] ? 'configured' : 'default'}</span>)}</div>
        <p className="mt-3 text-xs text-gray-500">Rollback history: {history.length} previous version(s) available. Up to 10 snapshots are retained.</p>
      </div>
    </section>
  );
}
