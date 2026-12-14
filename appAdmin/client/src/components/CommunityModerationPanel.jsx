import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function CommunityModerationPanel() {
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const load = async () => {
    setLoading(true); setMessage('');
    try { const { data } = await api.get('/community/admin/all', { params: { status } }); setItems(data.items || []); }
    catch (e) { setMessage(e.response?.data?.message || 'Could not load community submissions.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [status]);
  const moderate = async (id, action) => {
    try { await api.patch('/community/admin/' + id + '/moderate', { action }); setItems((current) => current.filter((item) => item._id !== id)); setMessage('Submission ' + action + 'd.'); }
    catch (e) { setMessage(e.response?.data?.message || 'Moderation failed.'); }
  };
  return (
    <section className="text-white">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Creator Community Review</h2><p className="text-sm text-gray-400">Only approved posts are visible in the mobile community feed.</p></div><select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-dark-600 bg-dark-800 px-3 py-2 text-sm"><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All</option></select></div>
      {message && <div className="mb-4 rounded-lg border border-dark-600 bg-dark-800 p-3 text-sm text-gray-300">{message}</div>}
      {loading ? <div className="py-12 text-center text-gray-400">Loading submissions…</div> : items.length === 0 ? <div className="rounded-xl border border-dark-600 bg-dark-800 p-10 text-center text-gray-400">No submissions for this status.</div> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((item) => <article key={item._id} className="overflow-hidden rounded-xl border border-dark-600 bg-dark-800"><a href={item.imageUrl} target="_blank" rel="noreferrer"><img src={item.imageUrl} alt="Creator submission" className="h-64 w-full object-cover" /></a><div className="space-y-2 p-4"><div className="flex justify-between gap-2"><strong>{item.creator?.name || 'Creator'}</strong><span className="rounded-full bg-dark-700 px-2 py-1 text-xs">{item.status}</span></div>{item.caption && <p className="text-sm text-gray-200">{item.caption}</p>}<p className="text-xs text-gray-400 line-clamp-4">{item.promptText}</p><p className="text-xs text-gray-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : ''} · {item.likeCount || 0} likes</p>{item.openReports > 0 && <p className="text-xs text-red-400">Reported by {item.openReports} users: {(item.reports || []).map((r) => r.reason).join(', ')}</p>}<div className="flex gap-2 pt-2">{item.status !== 'approved' && <button onClick={() => moderate(item._id, 'approve')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs">Approve</button>}{item.status !== 'rejected' && <button onClick={() => moderate(item._id, 'reject')} className="rounded-lg bg-red-900 px-3 py-2 text-xs">Reject</button>}<button onClick={async () => { if (!window.confirm('Delete permanently?')) return; try { await api.delete('/admin/community/' + item._id); load(); } catch (e) { setMessage(e.response?.data?.message || 'Delete failed.'); } }} className="rounded-lg bg-gray-700 px-3 py-2 text-xs">Delete</button></div></div></article>)}</div>}
    </section>
  );
}
