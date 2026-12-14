import { useEffect, useState } from 'react';
import api from '../api/axios';

const btn = 'rounded-lg bg-violet-600 px-3 py-2 text-xs';
const red = 'rounded-lg bg-red-900 px-3 py-2 text-xs';
const input = 'rounded-lg border border-dark-600 bg-dark-900 px-3 py-2 text-sm';
const card = 'rounded-xl border border-dark-600 bg-dark-800 p-4 space-y-2';
const empty = { title: '', imageUrl: '', linkUrl: '', order: 0 };

export default function ManagePanel({ type }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(type === 'limits' ? { hourly: 3, daily: 10 } : empty);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');
  const [message, setMessage] = useState('');
  const fail = (e) => setMessage(e.response?.data?.message || e.message);
  const load = () => api.get('/admin/' + type, { params: { q } })
    .then(({ data }) => (type === 'limits' ? setForm(data) : setItems(data))).catch(fail);
  useEffect(() => { load(); }, [q]);
  const run = async (request, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setMessage('');
    try { await request(); setMessage('Done'); await load(); } catch (e) { fail(e); }
  };
  const field = (name, label, kind = 'text') => (
    <label className="block text-xs text-gray-400">{label}
      <input type={kind} value={form[name] ?? ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} className={input + ' mt-1 w-full text-white'} />
    </label>
  );
  const saveBanner = () => run(async () => {
    await (editing ? api.put('/banners/' + editing, form) : api.post('/banners', form));
    setForm(empty); setEditing(null);
  });

  return (
    <section className="space-y-4 text-white">
      <h2 className="text-xl font-semibold capitalize">{type === 'limits' ? 'Generation limits' : type}</h2>
      {message && <p className="text-sm text-amber-300">{message}</p>}
      {type === 'users' && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or profile ID" className={input + ' w-full'} />}
      {type === 'limits' && <div className={card + ' max-w-sm'}>
        {field('hourly', 'Images per hour', 'number')}{field('daily', 'Images per day', 'number')}
        <button className={btn} onClick={() => run(() => api.put('/admin/limits', { hourly: +form.hourly, daily: +form.daily }))}>Save</button>
      </div>}
      {type === 'banners' && <div className={card + ' max-w-lg'}>
        {field('title', 'Title')}{field('imageUrl', 'Image URL')}{field('linkUrl', 'Link URL')}{field('order', 'Order', 'number')}
        <button className={btn} onClick={saveBanner}>{editing ? 'Update banner' : 'Add banner'}</button>
      </div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => <article key={i._id} className={card}>
          {i.imageUrl && <a href={i.imageUrl} target="_blank" rel="noreferrer"><img src={i.imageUrl} alt="" className="h-48 w-full rounded-lg object-cover" /></a>}
          <strong className="block break-words">{i.title || i.name || i.owner?.name || i.user?.name || 'Untitled'}</strong>
          <p className="break-words text-xs text-gray-400">{i.email || i.caption || i.promptText || i.linkUrl}</p>
          <div className="flex flex-wrap gap-2">
            {type === 'users' && <button className={btn} onClick={() => run(() => api.patch('/admin/users/' + i._id, { isBlocked: !i.isBlocked }))}>{i.isBlocked ? 'Unblock' : 'Block'}</button>}
            {type === 'banners' && <>
              <button className={btn} onClick={() => { setEditing(i._id); setForm({ title: i.title, imageUrl: i.imageUrl, linkUrl: i.linkUrl, order: i.order }); }}>Edit</button>
              <button className={btn} onClick={() => run(() => api.put('/banners/' + i._id, { isActive: !i.isActive }))}>{i.isActive ? 'Turn off' : 'Turn on'}</button>
            </>}
            <button className={red} onClick={() => run(() => api.delete((type === 'banners' ? '/banners/' : `/admin/${type}/`) + i._id), 'Delete permanently?')}>Delete</button>
          </div>
        </article>)}
      </div>
    </section>
  );
}
