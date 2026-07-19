import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-full flex flex-col">
      <header className="border-b border-sage-400 bg-pine text-paper">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-semibold tracking-tight">RxFlow</span>
            <span className="font-mono text-[11px] uppercase tracking-widest opacity-60">
              pharmacy platform
            </span>
          </Link>
          <nav className="flex items-center gap-6 text-sm">
            {user && (
              <Link to="/profile" className="hover:text-amber transition-colors">
                Profile
              </Link>
            )}
            {user ? (
              <button
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="font-mono text-xs uppercase tracking-wide border border-paper/40 rounded-sm px-3 py-1.5 hover:bg-paper hover:text-pine transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
              >
                Sign out
              </button>
            ) : (
              <Link
                to="/login"
                className="font-mono text-xs uppercase tracking-wide border border-paper/40 rounded-sm px-3 py-1.5 hover:bg-paper hover:text-pine transition-colors"
              >
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <div className="max-w-5xl mx-auto px-6 py-10">{children}</div>
      </main>
      <footer className="border-t border-sage-400 py-6">
        <div className="max-w-5xl mx-auto px-6 text-xs text-ink/60 font-mono">
          RxFlow is a demonstration platform. Not connected to a live pharmacy network.
        </div>
      </footer>
    </div>
  );
}
