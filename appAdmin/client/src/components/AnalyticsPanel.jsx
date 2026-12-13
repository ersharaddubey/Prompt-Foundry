import { useEffect, useState } from 'react';
import { Activity, Image as ImageIcon, Users, Library, ShieldCheck, TrendingUp } from 'lucide-react';
import api from '../api/axios';

const Metric = ({ icon: Icon, label, value, detail }) => (
  <div className="rounded-xl border border-dark-600 bg-dark-800 p-5">
    <div className="flex items-center justify-between text-gray-400"><span className="text-sm">{label}</span><Icon size={19} className="text-violet-400" /></div>
    <div className="mt-3 text-3xl font-bold text-white">{value ?? '—'}</div>
    <div className="mt-1 text-xs text-gray-500">{detail}</div>
  </div>
);

export default function AnalyticsPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true); setError('');
    try { const result = await api.get('/admin/analytics'); setData(result.data); }
    catch (e) { setError(e.response?.data?.message || 'Analytics could not be loaded. Check admin permissions.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const max = Math.max(1, ...(data?.recentGenerations || []).map((item) => item.count));
  return (
    <section className="space-y-6 text-white">
      <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Platform Analytics</h2><p className="text-sm text-gray-400">Live totals from existing MongoDB records. No user data is modified.</p></div><button onClick={load} className="rounded-lg bg-violet-600 px-4 py-2 text-sm">Refresh</button></div>
      {loading ? <div className="py-12 text-center text-gray-400">Loading analytics…</div> : error ? <div className="rounded-xl border border-red-900 bg-red-950/40 p-4 text-sm text-red-200">{error}</div> : data && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Metric icon={Users} label="Registered users" value={data.users} detail="All registered accounts" />
          <Metric icon={ImageIcon} label="User images" value={data.generatedImages} detail="Images saved in user Galleries" />
          <Metric icon={Library} label="Prompt library" value={data.prompts} detail="Existing public prompts" />
          <Metric icon={ShieldCheck} label="Pending community reviews" value={data.pendingCommunity} detail="Submissions awaiting moderation" />
          <Metric icon={Activity} label="Approved community posts" value={data.approvedCommunity} detail="Visible in public community feed" />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-dark-600 bg-dark-800 p-5"><h3 className="font-semibold">Image generations · last 7 days</h3><div className="mt-5 space-y-3">{(data.recentGenerations || []).length ? data.recentGenerations.map((item) => <div key={item._id} className="flex items-center gap-3"><span className="w-24 text-xs text-gray-400">{item._id}</span><div className="h-3 flex-1 rounded-full bg-dark-700"><div className="h-3 rounded-full bg-violet-500" style={{ width: (item.count / max * 100) + '%' }} /></div><span className="w-8 text-right text-xs text-gray-300">{item.count}</span></div>) : <p className="text-sm text-gray-500">No generation records in this period.</p>}</div></div>
          <div className="rounded-xl border border-dark-600 bg-dark-800 p-5"><h3 className="flex items-center gap-2 font-semibold"><TrendingUp size={17} className="text-violet-400" /> Top prompts</h3><div className="mt-4 space-y-3">{(data.topPrompts || []).map((item, index) => <div key={item._id || index} className="flex items-center justify-between gap-3 border-b border-dark-700 pb-3"><div className="min-w-0"><span className="mr-2 text-xs text-violet-300">#{index + 1}</span><span className="text-sm text-gray-200">{item.title}</span></div><span className="shrink-0 text-xs text-gray-400">{item.uses || 0} uses</span></div>)}</div></div>
        </div>
      </>}
    </section>
  );
}
