import { useEffect, useState } from 'react';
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

  const setGroupValue = (key, value) => {
    const nextGroup = { ...(draft?.[group] || {}), [key]: value };
    setDraft((current) => ({ ...current, [group]: nextGroup }));
    setRaw(pretty(nextGroup));
  };

  const setNestedValue = (parent, key, value) => {
    const nextGroup = { ...(draft?.[group] || {}), [parent]: { ...(draft?.[group]?.[parent] || {}), [key]: value } };
    setDraft((current) => ({ ...current, [group]: nextGroup }));
    setRaw(pretty(nextGroup));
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
          {group === 'theme' && <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {['primary','background','cardSurface','textPrimary','textSecondary','border','muted'].map((key) => <label key={key} className="flex items-center justify-between gap-3 rounded-lg border border-dark-600 bg-dark-900 p-3 text-sm"><span className="text-gray-300">{key}</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(draft?.theme?.[key] || '') ? draft.theme[key] : '#888888'} onChange={(e) => setGroupValue(key, e.target.value)} className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent"/></label>)}
            <label className="rounded-lg border border-dark-600 bg-dark-900 p-3 text-sm text-gray-300">Corner radius <input type="number" min="0" max="48" value={draft?.theme?.radius ?? 20} onChange={(e) => setGroupValue('radius', Number(e.target.value))} className="mt-2 w-full rounded bg-dark-800 px-3 py-2 text-white"/></label>
            <label className="rounded-lg border border-dark-600 bg-dark-900 p-3 text-sm text-gray-300">Font scale <input type="number" min="0.8" max="1.4" step="0.05" value={draft?.theme?.fontScale ?? 1} onChange={(e) => setGroupValue('fontScale', Number(e.target.value))} className="mt-2 w-full rounded bg-dark-800 px-3 py-2 text-white"/></label>
          </div>}
          {group === 'features' && <div className="mb-4 grid gap-2 sm:grid-cols-2">{Object.entries(draft?.features || {}).map(([key, value]) => <label key={key} className="flex items-center justify-between rounded-lg border border-dark-600 bg-dark-900 p-3 text-sm text-gray-200"><span>{key}</span><input type="checkbox" checked={value !== false} onChange={(e) => setGroupValue(key, e.target.checked)} className="h-4 w-4 accent-violet-500"/></label>)}</div>}
          {group === 'maintenance' && <div className="mb-4 space-y-3 rounded-lg border border-dark-600 bg-dark-900 p-3"><label className="flex items-center justify-between text-sm text-gray-200">Maintenance mode<input type="checkbox" checked={!!draft?.maintenance?.enabled} onChange={(e) => setGroupValue('enabled', e.target.checked)} className="h-4 w-4 accent-violet-500"/></label><textarea value={draft?.maintenance?.message || ''} onChange={(e) => setGroupValue('message', e.target.value)} placeholder="Maintenance message" className="min-h-20 w-full rounded bg-dark-800 p-3 text-sm text-white"/></div>}
          {group === 'businessGame' && <div className="mb-4 space-y-3 rounded-lg border border-dark-600 bg-dark-900 p-3"><label className="flex items-center justify-between text-sm text-gray-200">Business Game enabled<input type="checkbox" checked={draft?.businessGame?.enabled !== false} onChange={(e) => setGroupValue('enabled', e.target.checked)} className="h-4 w-4 accent-violet-500"/></label><label className="block text-xs text-gray-400">Disabled message<textarea value={draft?.businessGame?.copy?.disabledMessage || ''} onChange={(e) => setNestedValue('copy','disabledMessage',e.target.value)} className="mt-2 min-h-20 w-full rounded bg-dark-800 p-3 text-sm text-white"/></label></div>}
          {group === 'screens' && <div className="mb-4 space-y-2 rounded-lg border border-dark-600 bg-dark-900 p-3"><p className="text-sm font-medium text-gray-200">Home section visibility and titles</p>{(draft?.screens?.home?.sections || []).map((section,index) => <div key={section.id || index} className="grid gap-2 rounded bg-dark-800 p-2 sm:grid-cols-[1fr_auto]"><label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" checked={section.visible !== false} onChange={(e) => { const sections = [...draft.screens.home.sections]; sections[index] = { ...section, visible: e.target.checked }; setNestedValue('home','sections',sections); }} className="accent-violet-500"/>{section.id}</label><input value={section.title || ''} onChange={(e) => { const sections = [...draft.screens.home.sections]; sections[index] = { ...section, title: e.target.value }; setNestedValue('home','sections',sections); }} placeholder="Section title" className="rounded bg-dark-700 px-2 py-1 text-sm text-white"/></div>)}</div>}
          {group === 'navigation' && <div className="mb-4 space-y-2 rounded-lg border border-dark-600 bg-dark-900 p-3"><p className="text-sm font-medium text-gray-200">Bottom navigation tabs</p>{(draft?.navigation?.tabs || []).map((tab,index) => <div key={tab.id || index} className="grid gap-2 rounded bg-dark-800 p-2 sm:grid-cols-[1fr_1fr_auto]"><input value={tab.label || ''} onChange={(e) => { const tabs = [...draft.navigation.tabs]; tabs[index] = { ...tab, label: e.target.value }; setNestedValue('tabs','',tabs); }} className="rounded bg-dark-700 px-2 py-1 text-sm text-white"/><input type="number" min="1" value={tab.order || index + 1} onChange={(e) => { const tabs = [...draft.navigation.tabs]; tabs[index] = { ...tab, order: Number(e.target.value) }; setNestedValue('tabs','',tabs); }} className="rounded bg-dark-700 px-2 py-1 text-sm text-white"/><label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={tab.visible !== false} onChange={(e) => { const tabs = [...draft.navigation.tabs]; tabs[index] = { ...tab, visible: e.target.checked }; setNestedValue('tabs','',tabs); }} className="accent-violet-500"/>Visible</label></div>)}</div>}
          <label className="mb-2 block text-xs text-gray-400">Advanced JSON editor — edit complete schema values</label>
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
