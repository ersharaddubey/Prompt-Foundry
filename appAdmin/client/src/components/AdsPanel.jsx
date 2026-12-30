import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function AdsPanel() {
  const [provider, setProvider] = useState('crossindie');
  const [appylarKey, setAppylarKey] = useState('');
  const [adtogetherAppId, setAdtogetherAppId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.get('/ad-config')
      .then(({ data }) => { setProvider(data.provider); setAppylarKey(data.appylarKey); setAdtogetherAppId(data.adtogetherAppId || ''); setLoaded(true); })
      .catch((e) => setMessage(e.response?.data?.message || 'Setting load nahi hui'));
  }, []);

  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      await api.put('/admin/ad-config', { provider, appylarKey, adtogetherAppId });
      setMessage('Saved');
    } catch (e) {
      setMessage(e.response?.data?.message || 'Save nahi hua');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg space-y-4 rounded-xl border border-dark-700 bg-dark-800 p-5">
      <h2 className="text-lg font-semibold text-white">Ad Network</h2>
      <p className="text-sm text-amber-400">Appylar ka SDK abhi juda nahi hai (CrossIndie dikhega). AdTogether sirf naye app build me chalega; ad na mile to CrossIndie dikhega.</p>
      {[['crossindie', 'CrossIndie'], ['adtogether', 'AdTogether'], ['appylar', 'Appylar']].map(([id, label]) => (
        <label key={id} className="flex items-center gap-3 text-gray-300">
          <input type="radio" name="provider" checked={provider === id} onChange={() => setProvider(id)} />
          {label}
        </label>
      ))}
      {provider === 'adtogether' && (
        <label className="block text-sm text-gray-400">
          AdTogether App ID
          <input
            value={adtogetherAppId}
            onChange={(e) => setAdtogetherAppId(e.target.value)}
            placeholder="AdTogether dashboard > App IDs"
            className="mt-1 w-full rounded-lg border border-dark-700 bg-transparent px-3 py-2 text-white"
          />
        </label>
      )}
      {provider === 'appylar' && (
        <label className="block text-sm text-gray-400">
          Appylar app key
          <input
            value={appylarKey}
            onChange={(e) => setAppylarKey(e.target.value)}
            placeholder="Appylar app key"
            className="mt-1 w-full rounded-lg border border-dark-700 bg-transparent px-3 py-2 text-white"
          />
        </label>
      )}
      <button onClick={save} disabled={!loaded || saving} className="rounded-lg bg-violet-600 px-4 py-2 text-white disabled:opacity-50">
        {saving ? 'Saving...' : 'Save'}
      </button>
      {message && <p className="text-sm text-gray-400">{message}</p>}
    </div>
  );
}
