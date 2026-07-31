import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ApiError } from '../api/client';

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('patient@rxflow.demo');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  }

  if (user) {
    navigate('/dashboard');
  }

  return (
    <div className="max-w-sm mx-auto">
      <h1 className="font-display text-3xl font-semibold mb-1">Sign in</h1>
      <p className="text-sm text-ink/60 mb-8">Enter your RxFlow account details.</p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border border-sage-400 rounded-sm px-3 py-2 bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
          />
        </div>
        <div>
          <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-sage-400 rounded-sm px-3 py-2 bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-clay">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-pine text-paper rounded-sm py-2.5 font-medium hover:bg-pine-700 transition-colors disabled:opacity-60"
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <p className="text-sm text-ink/60 mt-6">
        New to RxFlow?{' '}
        <Link to="/signup" className="text-pine font-medium hover:underline">
          Create an account
        </Link>
      </p>

      <div className="mt-10 border border-sage-400 rounded-sm p-4 bg-white/60">
        <p className="text-xs font-mono uppercase tracking-wide text-ink/50 mb-2">Demo account</p>
        <p className="text-xs font-mono">patient@rxflow.demo</p>
        <p className="text-xs text-ink/50 mt-1">Password: DemoPass123!</p>
      </div>
    </div>
  );
}
