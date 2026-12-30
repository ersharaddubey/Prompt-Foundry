import { useEffect, useState } from 'react';
import api from '../api/axios';

const NETWORKS = [['crossindie', 'CrossIndie'], ['adtogether', 'AdTogether'], ['admob', 'Google AdMob']];
const PLACES = [
  ['game', 'Business Game'], ['home', 'Home'], ['favorites', 'Favorites'], ['community', 'Community'],
  ['generate', 'Generate'], ['history', 'Generation History'], ['editor', 'Image Editor'],
  ['team', 'Team Hub'], ['detail', 'Prompt Detail'], ['profile', 'Profile'], ['profiletools', 'Profile Tools'],
  ['stories', 'Stories'], ['gallery', 'Gallery'], ['follow', 'Followers / Following'], ['notifications', 'Notifications'],
  ['themes', 'Themes'], ['hidden', 'Hidden Side'], ['help', 'Help'], ['about', 'About'],
  ['login', 'Login'], ['forgot', 'Forgot Password'], ['call', 'Squad Call'],
];
// In pages par default me ad band hai.
const OFF_BY_DEFAULT = ['login', 'forgot', 'call'];
const NO_INTERSTITIAL = ['home', 'generate', 'notifications', 'profile', 'game', 'call', 'login', 'forgot'];
const input = 'mt-1 w-full rounded-lg border border-dark-700 bg-transparent px-3 py-2 text-white';
const select = 'rounded-lg border border-dark-700 bg-dark-800 px-3 py-1.5 text-white';

export default function AdsPanel() {
  const [form, setForm] = useState({ provider: 'crossindie', placements: {}, adtogetherAppId: '', admobBannerId: '', admobGameBannerId: '', admobTest: true, appOpen: false, rewardedInterstitial: false, rewardSsv: false, interstitialPlaces: [], nativePlaces: [] });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.get('/ad-config')
      .then(({ data }) => { setForm((f) => ({ ...f, ...data })); setLoaded(true); })
      .catch((e) => setMessage(e.response?.data?.message || 'Setting load nahi hui'));
  }, []);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const used = [form.provider, ...Object.values(form.placements)];
  if (form.appOpen || form.rewardedInterstitial || form.interstitialPlaces.length || form.nativePlaces.length) used.push('admob');

  const checks = (key, title, places) => (
    <div className="space-y-2 border-t border-dark-700 pt-3">
      <p className="text-sm text-gray-400">{title}</p>
      <div className="grid grid-cols-2 gap-2">
        {places.map(([place, label]) => (
          <label key={place} className="flex items-center gap-2 text-gray-300">
            <input
              type="checkbox"
              checked={form[key].includes(place)}
              onChange={(e) => set(key, e.target.checked ? [...form[key], place] : form[key].filter((p) => p !== place))}
            />
            {label}
          </label>
        ))}
      </div>
    </div>
  );

  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      await api.put('/admin/ad-config', form);
      setMessage('Saved. App me 5 minute tak me lag jayega.');
    } catch (e) {
      setMessage(e.response?.data?.message || 'Save nahi hua');
    } finally {
      setSaving(false);
    }
  };

  const field = (key, label, placeholder) => (
    <label className="block text-sm text-gray-400">
      {label}
      <input value={form[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} className={input} />
    </label>
  );

  return (
    <div className="max-w-lg space-y-4 rounded-xl border border-dark-700 bg-dark-800 p-5">
      <h2 className="text-lg font-semibold text-white">Ad Network</h2>
      <p className="text-sm text-amber-400">AdMob aur AdTogether sirf naye app build me chalenge; ad na mile to CrossIndie dikhega.</p>

      <label className="flex items-center justify-between gap-3 text-gray-300">
        Default network
        <select value={form.provider} onChange={(e) => set('provider', e.target.value)} className={select}>
          {NETWORKS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>

      <div className="space-y-2 border-t border-dark-700 pt-3">
        <p className="text-sm text-gray-400">Jagah ke hisaab se</p>
        {PLACES.map(([place, label]) => (
          <label key={place} className="flex items-center justify-between gap-3 text-gray-300">
            {label}
            <select
              value={form.placements[place] || ''}
              onChange={(e) => set('placements', { ...form.placements, [place]: e.target.value })}
              className={select}
            >
              <option value="">{OFF_BY_DEFAULT.includes(place) ? 'Default (band)' : 'Default'}</option>
              <option value="off">Ad band</option>
              {NETWORKS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        ))}
        <p className="text-xs text-gray-500">Game board ke side wale ads me AdMob nahi chalta (jagah patli hai).</p>
      </div>

      <label className="flex items-center gap-3 border-t border-dark-700 pt-3 text-gray-300">
        <input type="checkbox" checked={form.appOpen} onChange={(e) => set('appOpen', e.target.checked)} />
        App Open ad (app me wapas aane par)
      </label>
      {checks('interstitialPlaces', 'Interstitial: in screens se bahar aate waqt', PLACES.filter(([p]) => !NO_INTERSTITIAL.includes(p)))}
      <label className="flex items-center gap-3 text-gray-300">
        <input type="checkbox" checked={form.rewardedInterstitial} onChange={(e) => set('rewardedInterstitial', e.target.checked)} />
        Upar chuni screens par Rewarded Interstitial (user haan kare to, 1 ghanta ad-free)
      </label>
      <label className="flex items-center gap-3 text-gray-300">
        <input type="checkbox" checked={form.rewardSsv} onChange={(e) => set('rewardSsv', e.target.checked)} />
        Reward sirf Google verification se (AdMob me callback URL lagane ke baad hi; test ads par reward nahi milega)
      </label>
      {checks('nativePlaces', 'Native ad: in jagah par banner ki jagah', PLACES.filter(([p]) => p !== 'game'))}
      <p className="text-xs text-gray-500">Jis jagah "Ad band" hai wahan Native bhi nahi dikhega.</p>

      {used.includes('adtogether') && field('adtogetherAppId', 'AdTogether App ID', 'AdTogether dashboard > App IDs')}

      {used.includes('admob') && (
        <div className="space-y-3 border-t border-dark-700 pt-3">
          {field('admobBannerId', 'AdMob Banner ad unit ID', 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX')}
          {field('admobGameBannerId', 'Game ke liye alag ID (optional)', 'khali chhodo to upar wali chalegi')}
          <label className="flex items-center gap-3 text-gray-300">
            <input type="checkbox" checked={form.admobTest} onChange={(e) => set('admobTest', e.target.checked)} />
            Test ads (kamai nahi hoti; release ke baad band karein)
          </label>
        </div>
      )}

      <button onClick={save} disabled={!loaded || saving} className="rounded-lg bg-violet-600 px-4 py-2 text-white disabled:opacity-50">
        {saving ? 'Saving...' : 'Save'}
      </button>
      {message && <p className="text-sm text-gray-400">{message}</p>}
    </div>
  );
}
