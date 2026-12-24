import { useEffect, useState } from 'react';
import api from '../api/axios';

const btn = 'rounded-lg bg-violet-600 px-3 py-2 text-xs';
const red = 'rounded-lg bg-red-900 px-3 py-2 text-xs';
const card = 'rounded-xl border border-dark-600 bg-dark-800 p-4 space-y-2';

export default function ReportsPanel() {
  const [stories, setStories] = useState([]);
  const [chats, setChats] = useState([]);
  const [message, setMessage] = useState('');
  const fail = (e) => setMessage(e.response?.data?.message || e.message);
  const load = () => {
    api.get('/admin/story-reports').then(({ data }) => setStories(data)).catch(fail);
    api.get('/admin/game-reports').then(({ data }) => setChats(data.items || [])).catch(fail);
  };
  useEffect(load, []);
  const run = async (request, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setMessage('');
    try { await request(); setMessage('Done'); load(); } catch (e) { fail(e); }
  };
  const chatAction = (id, action, confirmText) => run(() => api.post('/admin/game-reports/' + id, { action }), confirmText);

  return (
    <section className="space-y-6 text-white">
      {message && <p className="text-sm text-amber-300">{message}</p>}
      <h2 className="text-xl font-semibold">Story reports ({stories.length})</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stories.map((s) => <article key={s._id} className={card}>
          <a href={s.imageUrl} target="_blank" rel="noreferrer"><img src={s.imageUrl} alt="Reported Story" className="h-48 w-full rounded-lg object-cover" /></a>
          <strong className="block">{s.owner?.name || 'User'}</strong>
          <p className="break-words text-xs text-gray-400">{s.caption}</p>
          <p className="text-xs text-red-400">Reported by {s.openReports}: {(s.reports || []).map((r) => r.reason).join(', ')}</p>
          <div className="flex gap-2">
            <button className={red} onClick={() => run(() => api.delete('/admin/stories/' + s._id), 'Delete this Story?')}>Delete</button>
            <button className={btn} onClick={() => run(() => api.post('/admin/stories/' + s._id + '/dismiss-reports'))}>Dismiss</button>
          </div>
        </article>)}
      </div>
      <h2 className="text-xl font-semibold">Game chat reports ({chats.length})</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {chats.map((c) => <article key={c._id} className={card}>
          <strong className="block">{c.username} <span className="text-xs text-gray-400">{c.email}</span></strong>
          <p className="break-words text-sm">{c.message}</p>
          <p className="text-xs text-gray-500">{new Date(c.createdAt).toLocaleString()}{c.chatBanned ? ' · chat banned' : ''}</p>
          <div className="flex flex-wrap gap-2">
            <button className={red} onClick={() => chatAction(c._id, 'remove', 'Remove this message?')}>Remove message</button>
            <button className={red} onClick={() => chatAction(c._id, 'ban', 'Remove the message and turn off chat for this player?')}>Ban from chat</button>
            <button className={btn} onClick={() => chatAction(c._id, 'dismiss')}>Dismiss</button>
          </div>
        </article>)}
      </div>
    </section>
  );
}
