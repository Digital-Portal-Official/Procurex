import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Building2, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companySlug, setCompanySlug] = useState('');
  const [showWorkspaceField, setShowWorkspaceField] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const [setupState, setSetupState] = useState({ needsSetup: false, needsSuperAdmin: false });
  const [setupMode, setSetupMode] = useState('none'); // 'none' | 'super_admin' | 'company'
  const [setupForm, setSetupForm] = useState({
    companyName: '',
    industry: 'general',
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  useEffect(() => {
    api
      .get('/auth/setup-status')
      .then(({ data }) => {
        setSetupState(data);
        if (data.needsSuperAdmin && data.needsSetup) setSetupMode('super_admin');
      })
      .catch(() => {});
  }, []);

  const submitSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const user = await login(email, password, companySlug);
      navigate(user.role === 'super_admin' ? '/admin' : '/dashboard');
    } catch (err) {
      const data = err.response?.data;
      if (data?.code === 'WORKSPACE_REQUIRED') {
        setShowWorkspaceField(true);
      }
      setError(data?.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setBusy(false);
    }
  };

  const submitBootstrap = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (setupForm.password !== setupForm.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      const endpoint = setupMode === 'super_admin' ? '/auth/bootstrap-super-admin' : '/auth/bootstrap';
      const payload =
        setupMode === 'super_admin'
          ? { name: setupForm.name, email: setupForm.email, password: setupForm.password }
          : {
              companyName: setupForm.companyName,
              industry: setupForm.industry,
              name: setupForm.name,
              email: setupForm.email,
              password: setupForm.password,
            };
      const { data } = await api.post(endpoint, payload);
      setSuccess(data.message);
      setEmail(setupForm.email);
      setSetupMode('none');
      setSetupState((s) => ({
        needsSetup: setupMode === 'company' ? false : s.needsSetup,
        needsSuperAdmin: setupMode === 'super_admin' ? false : s.needsSuperAdmin,
      }));
      setSetupForm({ companyName: '', industry: 'general', name: '', email: '', password: '', confirmPassword: '' });
    } catch (err) {
      setError(err.response?.data?.message || 'Setup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Enterprise Brand Panel */}
      <div className="relative flex flex-col justify-between bg-[#0f1f3d] p-8 text-white lg:col-span-5 lg:p-12">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563eb] text-sm font-extrabold text-white shadow">
            LP
          </div>
          <div>
            <p className="text-lg font-bold leading-tight tracking-tight">Ledger ProcureX</p>
            <p className="text-xs text-blue-200">Enterprise Procurement SaaS</p>
          </div>
        </div>

        <div className="my-10 space-y-5 lg:my-0">
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Complete control from requisition to payment.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            A multi-tenant procurement platform with configurable approvals, vendor quotations, purchase orders,
            goods receipts, automated three-way matching, and immutable audit trails.
          </p>
          <div className="grid gap-3 pt-2 text-xs text-slate-200 sm:grid-cols-2">
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-blue-400" />
              <span>Tenant-isolated RBAC security</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
              <Building2 className="h-4 w-4 shrink-0 text-blue-400" />
              <span>Multi-industry SaaS ready</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Controlled onboarding · Invite-only employee access
        </p>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex items-center justify-center bg-[#f4f6f9] p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          {setupMode !== 'none' ? (
            <form onSubmit={submitBootstrap} className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Initial Setup</p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">
                  {setupMode === 'super_admin' ? 'Create Platform Super Admin' : 'Initialize First Company'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {setupMode === 'super_admin'
                    ? 'Platform owner account for managing tenant companies, plans, and renewals.'
                    : 'Creates your initial company workspace and Company Admin account.'}
                </p>
              </div>

              {setupMode === 'company' && (
                <>
                  <div>
                    <label className="label">Company Name</label>
                    <input
                      className="input"
                      required
                      value={setupForm.companyName}
                      onChange={(e) => setSetupForm({ ...setupForm, companyName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Industry</label>
                    <select
                      className="input"
                      value={setupForm.industry}
                      onChange={(e) => setSetupForm({ ...setupForm, industry: e.target.value })}
                    >
                      <option value="general">General Business</option>
                      <option value="pharmaceutical">Pharmaceutical / Hospital</option>
                      <option value="it">IT & Computer</option>
                      <option value="manufacturing">Manufacturing</option>
                      <option value="construction">Construction</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="label">Full Name</label>
                <input
                  className="input"
                  required
                  value={setupForm.name}
                  onChange={(e) => setSetupForm({ ...setupForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Email Address</label>
                <input
                  className="input"
                  type="email"
                  required
                  value={setupForm.email}
                  onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Password (min 8 characters)</label>
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
                  required
                  value={setupForm.password}
                  onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Confirm Password</label>
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
                  required
                  value={setupForm.confirmPassword}
                  onChange={(e) => setSetupForm({ ...setupForm, confirmPassword: e.target.value })}
                />
              </div>

              {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</div>}

              <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
                {busy ? 'Setting up...' : setupMode === 'super_admin' ? 'Create Super Admin' : 'Create Company Workspace'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSetupMode('none');
                  setError('');
                }}
                className="btn-ghost w-full"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={submitSignIn} className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Welcome back</p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">Sign in to your account</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Use your work email and password to access your authorized workspace.
                </p>
              </div>

              <div>
                <label htmlFor="email" className="label">Work Email</label>
                <input
                  id="email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="password" className="label">Password</label>
                <div className="relative">
                  <input
                    id="password"
                    className="input pr-10"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {showWorkspaceField ? (
                <div>
                  <label htmlFor="companySlug" className="label">Workspace Code</label>
                  <input
                    id="companySlug"
                    className="input"
                    placeholder="e.g. al-shifa-pharma"
                    value={companySlug}
                    onChange={(e) => setCompanySlug(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Required when the same email belongs to more than one company.
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowWorkspaceField(true)}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  Have a specific workspace code?
                </button>
              )}

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700" role="alert">
                  {error}
                </div>
              )}
              {success && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800" role="status">
                  {success}
                </div>
              )}

              <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
                {busy ? 'Signing in...' : 'Sign In'}
                {!busy && <ArrowRight className="h-4 w-4" />}
              </button>

              {(setupState.needsSuperAdmin || setupState.needsSetup) && (
                <div className="border-t border-slate-200 pt-4 text-center">
                  <p className="mb-2 text-xs text-slate-500">Fresh installation detected</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {setupState.needsSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => setSetupMode('super_admin')}
                        className="btn-secondary text-xs"
                      >
                        Setup Super Admin
                      </button>
                    )}
                    {setupState.needsSetup && (
                      <button
                        type="button"
                        onClick={() => setSetupMode('company')}
                        className="btn-secondary text-xs"
                      >
                        Setup First Company
                      </button>
                    )}
                  </div>
                </div>
              )}

              <p className="text-center text-xs text-slate-500">
                Need access? Request an invitation link from your Company Admin.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
