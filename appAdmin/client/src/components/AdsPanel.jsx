import { useEffect, useState } from 'react';
import api from '../api/axios';

const NETWORKS = [['crossindie', 'CrossIndie'], ['adtogether', 'AdTogether'], ['admob', 'Google AdMob']];
const REWARDED_NETWORKS = [
  { id: 'admob', label: 'Google AdMob', note: 'Rewarded Video + Rewarded Interstitial supported.' },
  { id: 'adtogether', label: 'AdTogether', note: 'Current SDK provides banner and interstitial only; rewarded-video support is pending.' },
  { id: 'crossindie', label: 'CrossIndie', note: 'Banner-only network. Its SDK prohibits rewarding banner impressions or clicks.' },
];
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
const card = 'space-y-3 rounded-xl border border-dark-700 bg-dark-800 p-5';
const heading = 'font-semibold text-white';

export default function AdsPanel() {
  const [form, setForm] = useState({ provider: 'crossindie', rewardProvider: 'admob', placements: {}, adtogetherAppId: '', admobBannerId: '', admobGameBannerId: '', appOpen: false, rewardedInterstitial: false, rewardSsv: false, rewardLimitPoints: 10, rewardLimitInterstitial: 2, costAdfree: 1, costFreeze: 2, costTheme: 5, interstitialPlaces: [], nativePlaces: [] });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.get('/ad-config')
      .then(({ data }) => { setForm((f) => ({ ...f, ...data })); setLoaded(true); })
      .catch((e) => setMessage(e.response?.data?.message || 'Couldn’t load the setting'));
  }, []);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const used = [form.provider, ...Object.values(form.placements)];
  if (form.appOpen || form.rewardedInterstitial || form.interstitialPlaces.length || form.nativePlaces.length) used.push('admob');

  const toggle = (key, title, note) => (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-dark-700 p-4">
      <span>
        <span className="block text-gray-200">{title}</span>
        <span className="block text-xs text-gray-500">{note}</span>
      </span>
      <input type="checkbox" checked={!!form[key]} onChange={(e) => set(key, e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-violet-600" />
    </label>
  );

  const COLS = [['', 'Default'], ['off', 'Off'], ...NETWORKS];
  const nameOf = (id) => (id === 'off' ? 'Ad off' : NETWORKS.find(([n]) => n === id)?.[1]);
  const running = (place) => form.placements[place] || (OFF_BY_DEFAULT.includes(place) ? 'off' : form.provider);
  const setAll = (v) => set('placements', v ? Object.fromEntries(PLACES.map(([p]) => [p, v])) : {});
  const allowed = {
    interstitialPlaces: PLACES.map(([p]) => p).filter((p) => !NO_INTERSTITIAL.includes(p)),
    nativePlaces: PLACES.map(([p]) => p).filter((p) => p !== 'game'),
  };
  const box = 'h-4 w-4 accent-violet-600 disabled:opacity-20';

  const extraHead = (key, title) => (
    <th className="px-3 py-2 font-medium">
      <label className="flex cursor-pointer flex-col items-center gap-1">
        {title}
        <input
          type="checkbox"
          aria-label={`${title}: all screens`}
          className={box}
          checked={allowed[key].every((p) => form[key].includes(p))}
          onChange={(e) => set(key, e.target.checked ? allowed[key] : [])}
        />
      </label>
    </th>
  );

  const extraCell = (key, place, label, title) => (
    <td className="px-3 text-center">
      {allowed[key].includes(place) ? (
        <input
          type="checkbox"
          aria-label={`${label}: ${title}`}
          className={box}
          checked={form[key].includes(place)}
          onChange={(e) => set(key, e.target.checked ? [...form[key], place] : form[key].filter((x) => x !== place))}
        />
      ) : <span className="text-gray-600">–</span>}
    </td>
  );

  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      await api.put('/admin/ad-config', form);
      setMessage('Saved successfully. Open the app or return to it; ad settings refresh within 60 seconds.');
    } catch (e) {
      setMessage(e.response?.data?.message || 'Couldn’t save');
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
    <div className="w-full space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-white">Ad Network</h2>
        <p className="text-sm text-amber-400">AdMob and AdTogether work only in new app builds; CrossIndie shows if no ad is available.</p>
      </div>

      <section className={card}>
        <h3 className={heading}>Default network</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {NETWORKS.map(([id, label]) => (
            <label key={id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-4 ${form.provider === id ? 'border-violet-500 bg-violet-600/20 text-white' : 'border-dark-700 text-gray-300'}`}>
              <input type="radio" name="provider" checked={form.provider === id} onChange={() => set('provider', id)} className="accent-violet-600" />
              {label}
            </label>
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className={heading}>Screens</h3>
        <p className="text-sm text-gray-400">Tick one network per line. Click a column name to apply it to all screens.</p>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm text-gray-300">
            <thead>
              <tr className="border-b border-dark-700 text-gray-400">
                <th className="px-3 py-2 text-left font-medium">Screen</th>
                <th className="px-3 py-2 text-left font-medium">Running now</th>
                {COLS.map(([id, name]) => (
                  <th key={id} className="px-3 py-2">
                    <button type="button" onClick={() => setAll(id)} className="font-medium text-violet-400 underline">{name}: all</button>
                  </th>
                ))}
                {extraHead('interstitialPlaces', 'Interstitial')}
                {extraHead('nativePlaces', 'Native')}
              </tr>
            </thead>
            <tbody>
              {PLACES.map(([place, label]) => (
                <tr key={place} className="border-b border-dark-700 hover:bg-violet-600/10">
                  <td className="px-3 py-1.5 text-white">{label}</td>
                  <td className={`px-3 ${running(place) === 'off' ? 'text-gray-500' : 'text-green-400'}`}>{nameOf(running(place))}</td>
                  {COLS.map(([id, name]) => (
                    <td key={id} className="px-3 text-center">
                      <input
                        type="radio"
                        name={`net-${place}`}
                        aria-label={`${label}: ${name}`}
                        className={box}
                        checked={(form.placements[place] || '') === id}
                        onChange={() => set('placements', { ...form.placements, [place]: id })}
                      />
                    </td>
                  ))}
                  {extraCell('interstitialPlaces', place, label, 'Interstitial')}
                  {extraCell('nativePlaces', place, label, 'Native')}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-500">Login, Forgot Password and Squad Call are off on Default. AdMob doesn’t work in the game board’s side ads.</p>
      </section>

      <section className={card}>
        <h3 className={heading}>Rewarded ad network</h3>
        <p className="text-sm text-gray-400">Choose the reward network separately from banner ads. Rewards are granted only after a verified rewarded-video completion.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {REWARDED_NETWORKS.map(({ id, label, note }) => (
            <label key={id} className={`flex cursor-pointer flex-col gap-2 rounded-lg border p-4 ${(form.rewardProvider || 'admob') === id ? 'border-violet-500 bg-violet-600/20' : 'border-dark-700'}`}>
              <span className="flex items-center gap-2 text-sm font-medium text-white">
                <input type="radio" name="rewardProvider" value={id} checked={(form.rewardProvider || 'admob') === id} onChange={() => set('rewardProvider', id)} className="accent-violet-600" />
                {label}
              </span>
              <span className="text-xs leading-5 text-gray-400">{note}</span>
              {id === 'admob' ? <span className="text-xs font-medium text-green-400">Rewarded format available</span> : <span className="text-xs font-medium text-amber-400">Rewarded integration required</span>}
            </label>
          ))}
        </div>
        {form.rewardProvider !== 'admob' && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-300">
            Preference will be saved, but the current selected SDK does not expose a verified rewarded-video format. Reward claims remain blocked until that integration is added. Banner/interstitial views will never earn points.
          </p>
        )}
      </section>

      <section className={card}>
        <h3 className={heading}>AdMob ad formats</h3>
        <div className="grid gap-3 lg:grid-cols-3">
          {toggle('appOpen', 'App Open ad', 'Shown when returning to the app')}
          {toggle('rewardedInterstitial', 'Rewarded Interstitial', 'On the interstitial screens; 1 hour ad-free if accepted')}
          {toggle('rewardSsv', 'Verify rewards with Google', 'Only after adding the callback URL in AdMob')}
        </div>
      </section>

      <section className={card}>
        <h3 className={heading}>Rewards</h3>
        <label className="flex cursor-pointer items-center gap-3 text-gray-200">
          <input type="checkbox" className={box} checked={form.rewardLimitPoints > 0} onChange={(e) => set('rewardLimitPoints', e.target.checked ? 10 : 0)} />
          Rewarded ads on (users watch an ad to earn a point)
        </label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ['rewardLimitPoints', 'Rewarded ads per day'],
            ['rewardLimitInterstitial', 'Ad-free offers per day'],
            ['costAdfree', 'Points: 1 hour ad-free'],
            ['costFreeze', 'Points: streak freeze'],
            ['costTheme', 'Points: theme'],
          ].map(([key, label]) => (
            <label key={key} className="block text-sm text-gray-400">
              {label}
              <input type="number" min="0" max="1000" step="1" value={form[key]} onChange={(e) => set(key, e.target.value === '' ? '' : Number(e.target.value))} className={input} />
            </label>
          ))}
        </div>
        <p className="text-xs text-gray-500">0 turns that item off.</p>
      </section>

      {(used.includes('adtogether') || used.includes('admob')) && (
        <section className={card}>
          <h3 className={heading}>Ad IDs</h3>
          <div className="grid gap-3 lg:grid-cols-3">
            {used.includes('adtogether') && field('adtogetherAppId', 'AdTogether App ID', 'AdTogether dashboard > App IDs')}
            {used.includes('admob') && field('admobBannerId', 'AdMob Banner ad unit ID', 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX')}
            {used.includes('admob') && field('admobGameBannerId', 'Separate ID for the game (optional)', 'Leave empty to use the banner ID')}
          </div>
        </section>
      )}

      <div className="sticky bottom-0 flex items-center justify-end gap-4 rounded-xl border border-dark-700 bg-dark-800 p-4">
        {message && <p className="text-sm text-gray-400">{message}</p>}
        <button onClick={save} disabled={!loaded || saving} className="rounded-lg bg-violet-600 px-6 py-2 text-white disabled:opacity-50">
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </div>
    </div>
  );
}
