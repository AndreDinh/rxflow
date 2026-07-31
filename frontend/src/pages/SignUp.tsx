import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ApiError } from '../api/client';

export default function SignUp() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await signup(username, password);
      // Insurance and BIN eligibility are handled on the Profile page.
      navigate('/profile');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create your account right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto">
      <h1 className="font-display text-3xl font-semibold mb-1">Create your account</h1>
      <p className="text-sm text-ink/60 mb-8">
        Choose a username and password. You can add your insurance from your profile once you're
        signed in.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="username">
            Username
          </label>
          <input
            id="username"
            type="text"
            required
            minLength={3}
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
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
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-sage-400 rounded-sm px-3 py-2 bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
          />
          <p className="text-xs text-ink/50 mt-1">At least 8 characters.</p>
        </div>
        <div>
          <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="confirm-password">
            Confirm password
          </label>
          <input
            id="confirm-password"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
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
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <p className="text-sm text-ink/60 mt-6">
        Already have an account?{' '}
        <Link to="/login" className="text-pine font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
