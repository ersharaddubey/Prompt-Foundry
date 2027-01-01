import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Edit2,
  Save,
  X,
  Search,
  LayoutDashboard,
  FolderPlus,
  Upload,
  Bell,
  Send,
  Clock,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import StylesPanel from '../components/StylesPanel';
import ManagePanel from '../components/ManagePanel';
import AdsPanel from '../components/AdsPanel';
import ReportsPanel from '../components/ReportsPanel';
import WaImportPanel from '../components/waimport/WaImportPanel';
import AnalyticsPanel from '../components/AnalyticsPanel';
import CommunityModerationPanel from '../components/CommunityModerationPanel';
import AppConfigPanel from '../components/AppConfigPanel';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';

const emptyForm = {
  title: '',
  promptText: '',
  category: '',
  tags: '',
  authorName: 'Admin',
  authorUsername: '@admin',
};

export default function Admin() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const [tab, setTab] = useState('prompts'); // prompts | promo | categories
  const [prompts, setPrompts] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [totalPrompts, setTotalPrompts] = useState(0);
  const [selectedPrompts, setSelectedPrompts] = useState([]);
  const [bulkCategory, setBulkCategory] = useState('');
  const [previewPrompt, setPreviewPrompt] = useState(null);
  const PAGE_SIZE = 100;
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const promptsRequestRef = useRef(0);
  const [categoryCounts, setCategoryCounts] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  // New category
  const [newCat, setNewCat] = useState('');

  // Notifications
  const [notifications, setNotifications] = useState([]);
  const [notifForm, setNotifForm] = useState({ title: '', body: '' });
  const [notifSaving, setNotifSaving] = useState(false);

  useEffect(() => {
    if (!user) navigate('/login');
  }, [user, navigate]);

  const fetchCategories = async () => {
    try {
      const { data } = await api.get('/admin/categories');
      setCategories(data || []);
          } catch (e) {
      console.error(e);
    }
  };

  const fetchPrompts = async () => {
    const requestId = ++promptsRequestRef.current;
    try {
      setLoading(true);
      const { data } = await api.get('/prompts', {
        params: {
          search: search || undefined,
          category: categoryFilter || undefined,
          page,
          limit: PAGE_SIZE,
        },
      });
      if (requestId !== promptsRequestRef.current) return;
      setPrompts((current) => page === 1 ? (data.prompts || []) : [...current, ...(data.prompts || [])]);
      setPages(data.pages || 1);
      setTotalPrompts(data.total || 0);
    } catch (e) {
      if (requestId === promptsRequestRef.current) console.error(e);
    } finally {
      if (requestId === promptsRequestRef.current) setLoading(false);
    }
  };

  const fetchCategoryCounts = async () => {
    try {
      const { data } = await api.get('/prompts/category-counts');
      const counts = { ...(data.counts || {}) };
      // Support older API responses that include Uncategorized inside counts,
      // as well as responses that omit the dedicated uncategorized field.
      const embeddedUncategorized = Number(counts.Uncategorized ?? counts.uncategorized ?? 0);
      delete counts.Uncategorized;
      delete counts.uncategorized;
      const categoryTotal = Object.values(counts).reduce((sum, value) => sum + Number(value || 0), 0);
      const total = Math.max(Number(data.total ?? 0), categoryTotal + embeddedUncategorized);
      const uncategorized = data.uncategorized !== undefined && data.uncategorized !== null
        ? Number(data.uncategorized)
        : Math.max(embeddedUncategorized, total - categoryTotal);
      setCategoryCounts({ ...counts, All: total, Uncategorized: uncategorized });
    } catch (e) { console.error('Could not load category counts', e); }
  };

  // Include categories still used by prompt records even if their Category
  // document is inactive, missing, or was removed in an older admin version.
  const visibleCategories = [
    ...new Map([
      ...categories.map((category) => [String(category.name || '').trim().toLowerCase(), category]),
      ...Object.keys(categoryCounts)
        .filter((name) => !['all', 'uncategorized'].includes(name.toLowerCase()))
        .map((name) => [name.trim().toLowerCase(), { _id: `legacy-${name}`, name }]),
    ].filter(([key]) => key)).values(),
  ];

  const fetchNotifications = async () => {
    try {
      const { data } = await api.get('/admin/notifications');
      setNotifications(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchCategories();
    fetchNotifications();
    fetchCategoryCounts();
  }, [search, categoryFilter]);

  useEffect(() => {
    fetchPrompts();
  }, [search, categoryFilter, page]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm, category: '' });
    setImageFile(null);
    setImagePreview('');
    setShowForm(true);
  };

  const openEdit = (p) => {
    setEditingId(p._id);
    setForm({
      title: p.title || '',
      promptText: p.promptText || '',
      category: p.category || '',
      tags: (p.tags || []).join(', '),
      authorName: p.author?.name || 'Admin',
      authorUsername: p.author?.username || '@admin',
    });
    setImageFile(null);
    setImagePreview(p.imageUrl || '');
    setShowForm(true);
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage('Only image files allowed');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMessage('Max 10MB');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.promptText.trim()) {
      setMessage('Title and Prompt required');
      return;
    }
    if (!editingId && !imageFile) {
      setMessage('Image upload required (no URL)');
      return;
    }
    
    setSaving(true);
    setMessage('');

    const fd = new FormData();
    fd.append('title', form.title.trim());
    fd.append('promptText', form.promptText.trim());
    fd.append('category', form.category);
    fd.append('tags', form.tags);
    fd.append('authorName', form.authorName);
    fd.append('authorUsername', form.authorUsername);
    if (imageFile) fd.append('image', imageFile);

    try {
      if (editingId) {
        await api.put(`/prompts/${editingId}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setMessage('Prompt updated');
      } else {
        await api.post('/prompts', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setMessage('Prompt created');
      }
      setShowForm(false);
      fetchPrompts();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this prompt?')) return;
    try {
      await api.delete(`/prompts/${id}`);
      setPrompts((prev) => prev.filter((p) => p._id !== id));
      fetchPrompts();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Delete failed');
    }
  };

  const handleCategoryChange = async (id, newCategory) => {
    const current = prompts.find((item) => item._id === id);
    if (!current || (current.category || 'Uncategorized') === newCategory) return;
    try {
      const fd = new FormData();
      fd.append('category', newCategory);
      await api.put(`/prompts/${id}`, fd);
      if (categoryFilter === 'All') {
        setPrompts((items) => items.map((item) => item._id === id ? { ...item, category: newCategory } : item));
      } else {
        setPrompts((items) => items.filter((item) => item._id !== id));
      }
      await fetchCategoryCounts();
    } catch (e) {
      setMessage(e.response?.data?.message || 'Could not update category');
    }
  };

  const togglePromptSelection = (id) => setSelectedPrompts((current) => {
    if (current.includes(id)) return current.filter((x) => x !== id);
    if (current.length >= 500) { setMessage('You can select up to 500 prompts at a time.'); return current; }
    return [...current, id];
  });
  const selectAllVisiblePrompts = () => setSelectedPrompts((current) => {
    const visible = prompts.map((p) => p._id);
    if (visible.every((id) => current.includes(id))) return current.filter((id) => !visible.includes(id));
    return [...new Set([...current, ...visible])].slice(0, 500);
  });
  const bulkAssignCategory = async () => {
    if (!bulkCategory || !selectedPrompts.length) return;
    try {
      const ids = [...selectedPrompts];
      await api.post('/prompts/bulk-category', { ids, category: bulkCategory });
      if (categoryFilter === 'All') {
        setPrompts((items) => items.map((item) => ids.includes(item._id) ? { ...item, category: bulkCategory } : item));
      } else if ((categoryFilter === '__uncategorized__' ? 'Uncategorized' : categoryFilter).toLowerCase() !== bulkCategory.toLowerCase()) {
        setPrompts((items) => items.filter((p) => !ids.includes(p._id)));
      }
      setSelectedPrompts([]);
      setMessage('Selected prompts moved to ' + bulkCategory);
      setBulkCategory('');
      await fetchCategoryCounts();
    } catch (err) { setMessage(err.response?.data?.message || 'Bulk category update failed'); }
  };
  const bulkDeletePrompts = async () => {
    if (!selectedPrompts.length || !window.confirm('Permanently delete ' + selectedPrompts.length + ' selected prompts?')) return;
    try {
      await api.post('/prompts/bulk-delete', { ids: selectedPrompts });
      setPrompts((items) => items.filter((p) => !selectedPrompts.includes(p._id)));
      setTotalPrompts((n) => Math.max(0, n - selectedPrompts.length));
      setSelectedPrompts([]);
      setMessage('Selected prompts deleted');
      if (prompts.length <= selectedPrompts.length && page > 1) setPage((n) => n - 1);
      else fetchPrompts();
    } catch (err) { setMessage(err.response?.data?.message || 'Bulk delete failed'); }
  };

  const [aiRunning, setAiRunning] = useState(false);
  const aiCategorize = async () => {
    if (!window.confirm('Let AI categorize all Uncategorized prompts? New categories will be created if needed.')) return;
    setAiRunning(true);
    let moved = 0, retry = true;
    try {
      for (;;) {
        const { data } = await api.post('/prompts/ai-categorize', { retry });
        retry = false;
        moved += data.moved;
        setMessage(`AI ne ${moved} prompts catecategorized · Remaining: ${data.remaining}${data.failed ? ' · some failed' : ''}`);
        if (!data.remaining || !data.processed) break;
      }
    } catch (err) {
      setMessage(err.response?.data?.message || 'AI categorization failed');
    } finally {
      setAiRunning(false);
      setSelectedPrompts([]);
      fetchCategories();
      fetchCategoryCounts();
      if (page === 1) fetchPrompts(); else setPage(1);
    }
  };

  // —— Categories ——
  const editCategory = async (c, changes) => {
    try {
      await api.put(`/categories/${c._id}`, { name: c.name, isActive: c.isActive, order: c.order, ...changes });
      window.location.reload();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Update failed');
    }
  };

  const addCategory = async (e) => {
    e.preventDefault();
    if (!newCat.trim()) return;
    try {
      await api.post('/categories', { name: newCat.trim() });
      setNewCat('');
      setMessage('Category added');
      fetchCategories();
      fetchCategoryCounts();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed');
    }
  };

  const deleteCategory = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    try {
      await api.delete(`/categories/${id}`);
      fetchCategories();
      fetchCategoryCounts();
    } catch (e) {
      console.error(e);
    }
  };

  // —— Notifications ——
  const sendNotification = async (e) => {
    e.preventDefault();
    if (!notifForm.title.trim() || !notifForm.body.trim()) {
      setMessage('Both title and message are required');
      return;
    }
    if (!window.confirm('This message will go to all users. Send it?')) return;
    setNotifSaving(true);
    setMessage('');
    try {
      const { data } = await api.post('/admin/notifications', {
        title: notifForm.title.trim(),
        body: notifForm.body.trim(),
      });
      setMessage(`Sent: to the Notifications of ${data.recipients} users, push to ${data.sentCount} phones`);
      setNotifForm({ title: '', body: '' });
      fetchNotifications();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed');
    } finally {
      setNotifSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-dark-900">
      <Navbar />
      <div className="min-h-screen bg-dark-900">
      <div className="max-w-6xl mx-auto px-4 py-8 lg:ml-64">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <LayoutDashboard className="text-violet-400" size={28} />
            <div>
              <h1 className="text-2xl font-bold text-white">Admin Panel</h1>
              <p className="text-sm text-gray-400">
                Manage prompt images, categories, community reviews and notifications
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <Sidebar activeSection={tab} onSelect={(section) => { setTab(section); setSelectedPrompts([]); }} />

        {message && (
          <div className="mb-4 px-4 py-2.5 rounded-lg bg-dark-700 text-sm text-gray-200 border border-dark-600">
            {message}
          </div>
        )}

        {['users', 'stories', 'gallery', 'banners'].includes(tab) && <ManagePanel key={tab} type={tab} />}
        {tab === 'reports' && <ReportsPanel />}
        {tab === 'ads' && <AdsPanel />}
        {tab === 'wa' && <WaImportPanel />}
        {tab === 'analytics' && <AnalyticsPanel />}
        {tab === 'community' && <CommunityModerationPanel />}
        {tab === 'styles' && <StylesPanel />}
        {tab === 'app-config' && <AppConfigPanel />}

        {/* ========== PROMPTS TAB ========== */}
        {tab === 'prompts' && (
          <>
            <div className="flex flex-wrap gap-2 mb-4 rounded-xl border border-dark-600 bg-dark-800 p-3">
              <button onClick={() => { setCategoryFilter('All'); setPage(1); setSelectedPrompts([]); }} className={`px-3 py-2 rounded-lg text-sm ${categoryFilter === 'All' ? 'bg-violet-600 text-white' : 'text-gray-300 hover:bg-dark-700'}`}>
                All Categories <span className="ml-1 text-xs opacity-75">({categoryCounts.All || 0})</span>
              </button>
              <button onClick={() => { setCategoryFilter('__uncategorized__'); setPage(1); setSelectedPrompts([]); }} className={`px-3 py-2 rounded-lg text-sm ${categoryFilter === '__uncategorized__' ? 'bg-violet-600 text-white' : 'text-gray-300 hover:bg-dark-700'}`}>
                Uncategorized <span className="ml-1 text-xs opacity-75">({categoryCounts.Uncategorized || 0})</span>
              </button>
              {visibleCategories.map((c) => (
                <button key={c._id} onClick={() => { setCategoryFilter(c.name); setPage(1); setSelectedPrompts([]); }} className={`px-3 py-2 rounded-lg text-sm ${categoryFilter === c.name ? 'bg-violet-600 text-white' : 'text-gray-300 hover:bg-dark-700'}`}>
                  {c.name} <span className="ml-1 text-xs opacity-75">({categoryCounts[c.name] || 0})</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 mb-6">
              <div className="relative flex-1 min-w-[200px]">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                />
                <input
                  type="text"
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); setSelectedPrompts([]); }}
                  className="w-full pl-9 pr-4 py-2.5 bg-dark-800 border border-dark-600 rounded-xl text-sm text-white focus:outline-none focus:border-violet-500"
                />
              </div>
              <button
                onClick={openCreate}
                className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white px-4 py-2.5 rounded-xl font-medium transition"
              >
                <Plus size={18} /> Add Prompt
              </button>
              <button onClick={aiCategorize} disabled={aiRunning} className="px-4 py-2.5 rounded-xl border border-violet-500 text-sm text-white disabled:opacity-50">
                {aiRunning ? 'AI is working…' : `Categorize with AI (${categoryCounts.Uncategorized || 0})`}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-4 rounded-xl border border-dark-600 bg-dark-800 p-3">
              <label className="flex items-center gap-2 text-sm text-gray-300 mr-auto">
                <input type="checkbox" checked={prompts.length > 0 && prompts.every((p) => selectedPrompts.includes(p._id))} onChange={selectAllVisiblePrompts} />
                Select all visible ({prompts.length})
              </label>
              <span className="text-xs text-gray-400">{selectedPrompts.length} selected</span>
              <select value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)} className="rounded-lg bg-dark-900 border border-dark-600 px-3 py-2 text-xs text-white">
                <option value="">Choose category…</option>
                <option value="Uncategorized">Uncategorized</option>
                {visibleCategories.map((c) => <option key={c._id} value={c.name}>{c.name}</option>)}
              </select>
              <button onClick={bulkAssignCategory} disabled={!selectedPrompts.length || !bulkCategory} className="px-3 py-2 rounded-lg bg-violet-600 text-xs text-white disabled:opacity-40">Assign category</button>
              <button onClick={bulkDeletePrompts} disabled={!selectedPrompts.length} className="px-3 py-2 rounded-lg bg-red-900/70 text-xs text-red-200 disabled:opacity-40">Delete selected</button>
            </div>
            {loading && page === 1 ? (
              <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" /></div>
            ) : (
              <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {prompts.map((p) => (
                  <article key={p._id} className={`relative overflow-hidden rounded-xl border bg-dark-800 ${selectedPrompts.includes(p._id) ? 'border-violet-400 ring-2 ring-violet-500/30' : 'border-dark-600'}`}>
                    <label className="absolute top-2 left-2 z-10 rounded-md bg-black/70 p-1.5">
                      <input aria-label={`Select ${p.title}`} type="checkbox" checked={selectedPrompts.includes(p._id)} onChange={() => togglePromptSelection(p._id)} />
                    </label>
                    <button type="button" onClick={() => setPreviewPrompt(p)} className="block w-full text-left">
                      <img src={p.imageUrl} alt={p.title || 'Prompt image'} loading="lazy" className="w-full aspect-[3/4] object-cover bg-dark-900" />
                    </button>
                    <div className="p-3 space-y-2">
                      <p className="text-xs font-medium text-white line-clamp-2 min-h-8">{p.title}</p>
                      <select value={p.category || 'Uncategorized'} onChange={(e) => handleCategoryChange(p._id, e.target.value)} className="w-full bg-dark-900 border border-dark-600 rounded-lg px-2 py-1.5 text-xs text-white">
                        <option value="Uncategorized">Uncategorized</option>
                        {visibleCategories.map((c) => <option key={c._id} value={c.name}>{c.name}</option>)}
                      </select>
                      <div className="flex items-center justify-between text-[11px] text-gray-400">
                        <span>{p.uses || 0} uses</span>
                        <div className="flex gap-2">
                          <button onClick={() => openEdit(p)} className="text-violet-300 hover:text-white">Edit</button>
                          <button onClick={() => handleDelete(p._id)} className="text-red-400 hover:text-red-300">Delete</button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {!loading && prompts.length === 0 && <p className="py-10 text-center text-sm text-gray-500">No prompts found.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 mt-5 text-sm text-gray-400">
              <span>Showing {prompts.length} of {totalPrompts} prompts</span>
              {prompts.length < totalPrompts && (
                <button onClick={() => setPage((n) => n + 1)} disabled={loading} className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50">
                  {loading ? 'Loading…' : 'Load More (100)'}
                </button>
              )}
            </div>
          </>
        )}

        {/* ========== CATEGORIES TAB ========== */}
        {tab === 'categories' && (
          <div className="space-y-6 max-w-lg">
            <form
              onSubmit={addCategory}
              className="bg-dark-800 border border-dark-600 rounded-2xl p-5 space-y-4"
            >
              <h3 className="font-semibold text-white flex items-center gap-2">
                <FolderPlus size={18} className="text-violet-400" />
                Add New Category
              </h3>
              <div className="flex gap-2">
                <input
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  placeholder="e.g. Travel Posters"
                  className="flex-1 px-3 py-2.5 bg-dark-900 border border-dark-600 rounded-xl text-sm text-white focus:outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-sm font-medium"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {visibleCategories.map((c) => (
                <div
                  key={c._id}
                  className="flex items-center justify-between bg-dark-800 border border-dark-600 rounded-xl px-4 py-3"
                >
                  <span className="text-white text-sm">{c.name} <span className="ml-2 text-xs text-gray-400">{categoryCounts[c.name] || 0} images</span></span>
                  <span className="ml-auto mr-2 flex gap-2 text-xs text-gray-300">
                    <button onClick={() => { const name = window.prompt('Category name', c.name)?.trim(); if (name) editCategory(c, { name }); }}>Rename</button>
                    <button onClick={() => { const order = window.prompt('Display order', c.order ?? 0); if (order !== null && !Number.isNaN(Number(order))) editCategory(c, { order: Number(order) }); }}>Order</button>
                    <button onClick={() => editCategory(c, { isActive: c.isActive === false })}>{c.isActive === false ? 'Show' : 'Hide'}</button>
                  </span>
                  <button
                    onClick={() => deleteCategory(c._id)}
                    className="p-1.5 rounded-lg hover:bg-red-900/40 text-gray-400 hover:text-red-400"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              {categories.length === 0 && (
                <p className="text-gray-500 text-sm text-center py-6">
                  No categories. Add one above.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ========== NOTIFICATIONS TAB ========== */}
        {tab === 'notifications' && (
          <div className="space-y-6">
            <form
              onSubmit={sendNotification}
              className="bg-dark-800 border border-dark-600 rounded-2xl p-5 space-y-4 max-w-lg"
            >
              <h3 className="font-semibold text-white flex items-center gap-2">
                <Bell size={18} className="text-violet-400" />
                Send Message to All Users
              </h3>
              <p className="text-xs text-gray-500">
                The message will be pushed to all users’ phones and shown in the app’s Notifications tab.
              </p>
              <div>
                <label className="text-xs text-gray-400">Title *</label>
                <input
                  value={notifForm.title}
                  onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
                  maxLength={80}
                  placeholder="e.g. New feature is live!"
                  className="w-full mt-1 px-3 py-2.5 bg-dark-900 border border-dark-600 rounded-xl text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Message *</label>
                <textarea
                  value={notifForm.body}
                  onChange={(e) => setNotifForm({ ...notifForm, body: e.target.value })}
                  maxLength={500}
                  rows={3}
                  className="w-full mt-1 px-3 py-2.5 bg-dark-900 border border-dark-600 rounded-xl text-sm text-white resize-none"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={notifSaving}
                className="flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-sm font-medium disabled:opacity-50"
              >
                <Send size={14} /> {notifSaving ? 'Sending…' : 'Send to all'}
              </button>
            </form>

            <div className="overflow-x-auto rounded-xl border border-dark-600">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-dark-800 text-left text-gray-400">
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Message</th>
                    <th className="px-4 py-3">Sent at</th>
                    <th className="px-4 py-3">In app</th>
                    <th className="px-4 py-3">Push</th>
                  </tr>
                </thead>
                <tbody>
                  {notifications.map((n) => (
                    <tr key={n._id} className="border-t border-dark-700">
                      <td className="px-4 py-3 text-white font-medium max-w-[160px] truncate">{n.title}</td>
                      <td className="px-4 py-3 text-gray-400 max-w-[260px] truncate">{n.body}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{new Date(n.createdAt).toLocaleString()}</td>
                      <td className="px-4 py-3 text-gray-400">{n.recipients} users</td>
                      <td className="px-4 py-3 text-gray-400">
                        {n.sentCount}/{n.sentCount + n.failedCount}
                      </td>
                    </tr>
                  ))}
                  {notifications.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                        No messages sent yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {previewPrompt && (
          <div className="fixed inset-0 z-[60] bg-black/80 p-4 flex items-center justify-center" onClick={() => setPreviewPrompt(null)}>
            <div className="w-full max-w-3xl max-h-[90vh] overflow-auto rounded-2xl border border-dark-500 bg-dark-800 p-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between gap-3 mb-3"><h3 className="font-semibold text-white">{previewPrompt.title}</h3><button onClick={() => setPreviewPrompt(null)} className="text-gray-300">Close ✕</button></div>
              <img src={previewPrompt.imageUrl} alt={previewPrompt.title} className="max-h-[65vh] w-full object-contain rounded-xl bg-dark-900" />
              <p className="mt-3 text-sm text-gray-300 whitespace-pre-wrap">{previewPrompt.promptText}</p>
              <div className="flex gap-2 mt-4"><button onClick={() => { setPreviewPrompt(null); openEdit(previewPrompt); }} className="px-4 py-2 rounded-lg bg-violet-600 text-sm text-white">Edit prompt</button><button onClick={() => togglePromptSelection(previewPrompt._id)} className="px-4 py-2 rounded-lg border border-dark-500 text-sm text-white">{selectedPrompts.includes(previewPrompt._id) ? 'Deselect' : 'Select'}</button></div>
            </div>
          </div>
        )}

        {/* ========== PROMPT FORM MODAL ========== */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="bg-dark-800 border border-dark-600 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-5 border-b border-dark-600">
                <h2 className="text-lg font-semibold text-white">
                  {editingId ? 'Edit Prompt' : 'New Prompt'}
                </h2>
                <button
                  onClick={() => setShowForm(false)}
                  className="text-gray-400 hover:text-white"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSave} className="p-5 space-y-4">
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">
                    Title *
                  </label>
                  <input
                    value={form.title}
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value })
                    }
                    className="w-full px-3 py-2.5 bg-dark-900 border border-dark-600 rounded-lg text-sm text-white"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-400 mb-1 block">
                    Prompt Text *
                  </label>
                  <textarea
                    value={form.promptText}
                    onChange={(e) =>
                      setForm({ ...form, promptText: e.target.value })
                    }
                    rows={4}
                    className="w-full px-3 py-2.5 bg-dark-900 border border-dark-600 rounded-lg text-sm text-white resize-none"
                    required
                  />
                </div>

                {/* Image UPLOAD only — no URL */}
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">
                    Image * (Upload only, no link)
                  </label>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 py-3 border border-dashed border-dark-500 rounded-xl text-sm text-gray-300 hover:border-violet-500 hover:text-white transition"
                  >
                    <Upload size={18} />
                    {imageFile ? imageFile.name : 'Choose image file'}
                  </button>
                  {imagePreview && (
                    <img
                      src={imagePreview}
                      alt="preview"
                      className="mt-2 h-28 rounded-lg object-cover"
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs text-gray-400 mb-1 block">
                    Category (optional)
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    className="w-full px-3 py-2.5 bg-dark-900 border border-dark-600 rounded-lg text-sm text-white"
                  >
                    <option value="">Uncategorized (not assigned)</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-500 mt-1">
                    If you don’t select a category, the image stays in All Categories.
                  </p>
                </div>

                <div>
                  <label className="text-xs text-gray-400 mb-1 block">
                    Tags (comma separated)
                  </label>
                  <input
                    value={form.tags}
                    onChange={(e) =>
                      setForm({ ...form, tags: e.target.value })
                    }
                    className="w-full px-3 py-2.5 bg-dark-900 border border-dark-600 rounded-lg text-sm text-white"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="flex-1 py-2.5 rounded-xl border border-dark-500 text-gray-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 text-white font-medium disabled:opacity-50"
                  >
                    <Save size={16} />
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
