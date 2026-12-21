import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const demoAccounts = [
  { email: 'requester@procurex.test', label: 'Requester' },
  { email: 'approver@procurex.test', label: 'Approver' },
  { email: 'finance@procurex.test', label: 'Finance' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Demo@123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-900 to-slate-900 p-6">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center text-white">
          <div className="text-4xl font-bold tracking-tight">ProcureX</div>
          <div className="mt-2 text-sm text-indigo-200">Requisition to payment, in one place</div>
        </div>

        <form onSubmit={submit} className="card space-y-4 p-8">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Password</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>

          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
            {busy ? 'Signing in...' : 'Sign in'}
          </button>

          <div className="border-t border-slate-200 pt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Demo accounts</p>
            <div className="flex flex-wrap gap-2">
              {demoAccounts.map((d) => (
                <button
                  key={d.email}
                  type="button"
                  onClick={() => setEmail(d.email)}
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                >
                  {d.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Password: Demo@123</p>
          </div>
        </form>
      </div>
    </div>
  );
}
