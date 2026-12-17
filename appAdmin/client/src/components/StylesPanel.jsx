import { useEffect, useState } from 'react';
import api from '../api/axios';

const empty = { label: '', suffix: '', order: 0, note: '', isActive: true };

export default function StylesPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setMessage('');
    try {
      const { data } = await api.get('/styles/admin/all');
      setItems(data.items || []);
    } catch (e) {
      setMessage(e.response?.data?.message || 'Could not load styles');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const startEdit = (item) => {
    setEditingId(item._id);
    setForm({
      label: item.label || '',
      suffix: item.suffix || '',
      order: item.order ?? 0,
      note: item.note || '',
      isActive: item.isActive !== false,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(empty);
  };

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage('');
    try {
      if (editingId) {
        await api.put('/styles/admin/' + editingId, form);
        setMessage('Style updated');
      } else {
        await api.post('/styles/admin', form);
        setMessage('Style created');
      }
      resetForm();
      await load();
    } catch (err) {
      setMessage(err.response?.data?.message || err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this style?')) return;
    try {
      await api.delete('/styles/admin/' + id);
      setItems((cur) => cur.filter((x) => x._id !== id));
      setMessage('Style deleted');
    } catch (e) {
      setMessage(e.response?.data?.message || 'Delete failed');
    }
  };

  const toggleActive = async (item) => {
    try {
      const { data } = await api.put('/styles/admin/' + item._id, { isActive: !item.isActive });
      setItems((cur) => cur.map((x) => (x._id === item._id ? data : x)));
    } catch (e) {
      setMessage(e.response?.data?.message || 'Update failed');
    }
  };

  return (
    <section className="text-white">
      <div className="mb-5">
        <h2 className="text-xl font-semibold">Curated Style Presets</h2>
        <p className="text-sm text-gray-400 mt-1">
          Up to 50 active styles appear on the Generate screen. Update weekly as trends change — each style appends text to the user prompt for external LLMs.
        </p>
      </div>

      {message && <div className="mb-4 rounded-lg border border-dark-600 bg-dark-800 p-3 text-sm text-gray-300">{message}</div>}

      <form onSubmit={save} className="mb-6 rounded-xl border border-dark-600 bg-dark-800 p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-gray-300">Label
            <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required maxLength={60}
              className="mt-1 w-full rounded-lg border border-dark-600 bg-dark-900 px-3 py-2 text-sm" placeholder="e.g. Cyberpunk" />
          </label>
          <label className="text-sm text-gray-300">Order
            <input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) || 0 })}
              className="mt-1 w-full rounded-lg border border-dark-600 bg-dark-900 px-3 py-2 text-sm" />
          </label>
        </div>
        <label className="block text-sm text-gray-300">Prompt suffix (sent to LLM)
          <textarea value={form.suffix} onChange={(e) => setForm({ ...form, suffix: e.target.value })} required maxLength={400} rows={3}
            className="mt-1 w-full rounded-lg border border-dark-600 bg-dark-900 px-3 py-2 text-sm" placeholder="Style keywords appended to the user prompt…" />
        </label>
        <label className="block text-sm text-gray-300">Admin note (optional)
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={120}
            className="mt-1 w-full rounded-lg border border-dark-600 bg-dark-900 px-3 py-2 text-sm" placeholder="trending this week" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {saving ? 'Saving…' : editingId ? 'Update style' : 'Add style'}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="rounded-lg bg-dark-700 px-4 py-2 text-sm">Cancel</button>
          )}
        </div>
      </form>

      {loading ? (
        <div className="py-12 text-center text-gray-400">Loading styles…</div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-gray-500 mb-2">{items.filter((x) => x.isActive).length} active · {items.length} total (max 50 shown in app)</p>
          {items.map((item) => (
            <article key={item._id} className="rounded-xl border border-dark-600 bg-dark-800 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-white">{item.label}</strong>
                    <span className="text-xs text-gray-500">#{item.order}</span>
                    {!item.isActive && <span className="text-xs text-amber-400">inactive</span>}
                    {item.note ? <span className="text-xs text-violet-300">{item.note}</span> : null}
                  </div>
                  <p className="mt-1 text-sm text-gray-400 line-clamp-2">{item.suffix}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => toggleActive(item)} className="rounded-lg bg-dark-700 px-3 py-1.5 text-xs">
                    {item.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button type="button" onClick={() => startEdit(item)} className="rounded-lg bg-violet-600/30 px-3 py-1.5 text-xs text-violet-200">Edit</button>
                  <button type="button" onClick={() => remove(item._id)} className="rounded-lg bg-gray-700 px-3 py-1.5 text-xs">Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
