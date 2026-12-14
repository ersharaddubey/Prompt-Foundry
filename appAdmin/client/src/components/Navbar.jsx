import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Heart, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ onSearch }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-50 bg-dark-900/95 backdrop-blur-md border-b border-dark-600">
      <div className="max-w-[1600px] mx-auto px-4 py-3 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
            <Sparkles size={18} className="text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight hidden sm:block">
            Prompt Foundry
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">


          {user ? (
            <div className="relative">
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center gap-2 bg-dark-700 hover:bg-dark-600 rounded-full px-3 py-1.5 transition"
              >
                <div className="w-7 h-7 rounded-full bg-violet-600 flex items-center justify-center text-xs font-bold">
                  {user.name?.[0]?.toUpperCase()}
                </div>
                <span className="text-sm hidden sm:block">{user.name}</span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-dark-700 border border-dark-500 rounded-xl shadow-xl py-2 z-50">
                  <Link
                    to="/favorites"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-4 py-2.5 hover:bg-dark-600 text-sm"
                  >
                    <Heart size={16} /> Favorites
                  </Link>
                  <button
                    onClick={() => {
                      logout();
                      setMenuOpen(false);
                      navigate('/');
                    }}
                    className="flex items-center gap-2 px-4 py-2.5 hover:bg-dark-600 text-sm w-full text-left text-red-400"
                  >
                    <LogOut size={16} /> Logout
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="text-sm text-gray-300 hover:text-white px-3 py-2"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="text-sm bg-white text-black hover:bg-gray-200 px-4 py-2 rounded-full font-medium transition"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
