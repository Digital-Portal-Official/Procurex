import { ShieldAlert, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fmtDate } from '../utils';

export default function SubscriptionBlocked({ info }) {
  const { logout, refreshMe } = useAuth();
  const status = info?.subscriptionStatus || 'expired';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-rose-600">
          Subscription {status}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Workspace Access Temporarily Locked
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {info?.message ||
            'Your company subscription is currently inactive or expired. Protected procurement operations are disabled until renewal is verified.'}
        </p>

        {(info?.companyName || info?.licenseExpiry) && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs text-slate-600">
            {info?.companyName && (
              <div className="flex justify-between py-0.5">
                <span>Workspace</span>
                <strong className="text-slate-900">{info.companyName}</strong>
              </div>
            )}
            {info?.licenseExpiry && (
              <div className="flex justify-between py-0.5">
                <span>Expiry Date</span>
                <strong className="text-slate-900">{fmtDate(info.licenseExpiry)}</strong>
              </div>
            )}
          </div>
        )}

        <p className="mt-4 text-xs text-slate-500">
          Your company data, historical transactions, and audit records remain completely safe. Contact your administrator or Ledger ProcureX support to renew.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => refreshMe()}>
            <RefreshCw className="h-4 w-4" />
            Check Status
          </button>
          <button type="button" className="btn-navy" onClick={() => logout()}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
