import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const u = await login(identifier, password);
      navigate(u.isAdmin ? '/admin' : '/account');
    } catch (error: any) {
      setErr(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-3xl border border-espresso/10 bg-white/90 p-6 shadow-card sm:p-8">
        <p className="text-center text-xs uppercase tracking-[0.2em] text-terracotta">Welcome Back</p>
        <h1 className="mt-1 text-center font-serif text-3xl font-medium sm:text-4xl">Sign In</h1>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-medium">Email or Mobile</label>
            <input
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="input-boutique mt-1"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="text-xs font-medium">Password</label>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-boutique mt-1"
            />
          </div>
          {err ? <p className="text-xs text-red-700">{err}</p> : null}
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-espresso/75">
          New to ROOPROOM?{' '}
          <Link to="/register" className="font-medium text-terracotta underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
      });
      navigate('/account');
    } catch (error: any) {
      setErr(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-3xl border border-espresso/10 bg-white/90 p-6 shadow-card sm:p-8">
        <p className="text-center text-xs uppercase tracking-[0.2em] text-terracotta">Join ROOPROOM</p>
        <h1 className="mt-1 text-center font-serif text-3xl font-medium sm:text-4xl">Create Account</h1>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-medium">Full Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-boutique mt-1" />
          </div>
          <div>
            <label className="text-xs font-medium">Email *</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-boutique mt-1" />
          </div>
          <div>
            <label className="text-xs font-medium">Mobile Number (Optional)</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-boutique mt-1" />
          </div>
          <div>
            <label className="text-xs font-medium">Password (min 8 characters) *</label>
            <input required minLength={8} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="input-boutique mt-1" />
          </div>
          {err ? <p className="text-xs text-red-700">{err}</p> : null}
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-espresso/75">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-terracotta underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
