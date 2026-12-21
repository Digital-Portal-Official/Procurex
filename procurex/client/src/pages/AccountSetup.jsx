import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { CheckCircle2, KeyRound } from 'lucide-react';
import api from '../api';
import { roleLabel } from '../utils';
import { PasswordInput } from '../components/UI';

export default function AccountSetup() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [account, setAccount] = useState(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get(`/auth/account-setup/${token}`)
      .then(({ data }) => setAccount(data))
      .catch((err) => setError(err.response?.data?.message || 'Setup link is invalid or has expired'));
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Password must be at least 8 characters long');
    if (password !== confirmPassword) return setError('Passwords do not match');
    setBusy(true);
    try {
      const { data } = await api.post(`/auth/account-setup/${token}`, { password });
      setSuccess(data.message);
      window.setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not activate account');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#0f1f3d] text-white">
          <KeyRound className="h-5 w-5" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Account Invitation</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Set your password</h1>

        {account && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
            <div className="font-semibold text-slate-900">{account.name}</div>
            <div>{account.email}</div>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <span className="rounded-full bg-white px-2 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200">
                {account.companyName}
              </span>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 font-medium text-blue-700 ring-1 ring-blue-200">
                {roleLabel(account.role)}
              </span>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {success ? (
          <div className="mt-5 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>{success} Redirecting to login...</span>
          </div>
        ) : (
          account && (
            <form onSubmit={submit} className="mt-5 space-y-4">
              <div>
                <label className="label">New Password</label>
                <PasswordInput
                  className="input"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Confirm Password</label>
                <PasswordInput
                  className="input"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
                {busy ? 'Activating account...' : 'Set Password & Activate'}
              </button>
            </form>
          )
        )}

        <div className="mt-5 text-center">
          <Link to="/login" className="text-xs font-medium text-blue-700 hover:underline">
            Return to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
