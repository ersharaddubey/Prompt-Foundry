import { useState } from 'react';
import {
  Menu, X, LayoutDashboard, Users, Images, FolderOpen, Upload, Sparkles, Bell, SlidersHorizontal,
} from 'lucide-react';

const ITEMS = [
  { id: 'analytics', label: 'Analytics', icon: LayoutDashboard },
  { id: 'community', label: 'Community Review', icon: Users },
  { id: 'reports', label: 'Reports', icon: Bell },
  { id: 'prompts', label: 'Prompts', icon: Images },
  { id: 'categories', label: 'Categories', icon: FolderOpen },
  { id: 'styles', label: 'Style Presets', icon: Sparkles },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'stories', label: 'Stories', icon: Images },
  { id: 'gallery', label: 'User Galleries', icon: Images },
  { id: 'banners', label: 'Banners', icon: Images },
  { id: 'ads', label: 'Ad Network', icon: Sparkles },
  { id: 'app-config', label: 'App Configuration', icon: SlidersHorizontal },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'wa', label: 'WhatsApp Import', icon: Upload },
];

export default function Sidebar({ activeSection, onSelect }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen((value) => !value)}
        className="lg:hidden fixed bottom-6 left-6 z-[60] w-12 h-12 rounded-full bg-violet-600 text-white flex items-center justify-center shadow-lg"
        aria-label="Toggle admin sidebar"
      >
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>
      <aside className={`fixed top-[57px] left-0 bottom-0 z-40 w-64 bg-dark-800 border-r border-dark-700 overflow-y-auto transition-transform duration-300 ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 px-3">Admin Menu</p>
          <nav className="space-y-1">
            {ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => { onSelect(id); setOpen(false); }}
                className={`w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-lg text-sm transition ${activeSection === id ? 'bg-violet-600/20 text-violet-300 font-semibold' : 'text-gray-400 hover:bg-dark-700 hover:text-white'}`}
                aria-current={activeSection === id ? 'page' : undefined}
              >
                <Icon size={17} /> <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>
      </aside>
      {open && <button aria-label="Close sidebar overlay" className="lg:hidden fixed inset-0 z-30 bg-black/50" onClick={() => setOpen(false)} />}
    </>
  );
}
