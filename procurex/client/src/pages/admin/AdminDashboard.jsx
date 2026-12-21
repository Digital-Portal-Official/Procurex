import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Users,
  Wallet,
  ShoppingCart,
  AlertTriangle,
  Activity,
  ArrowRight,
  Server,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import api from '../../api';
import { PageHeader, StatCard, LoadingState, EmptyState } from '../../components/UI';
import StatusBadge from '../../components/StatusBadge';
import { daysUntil, fmtDate, fmtMoney } from '../../utils';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/super-admin/dashboard')
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingState label="Loading platform telemetry..." />;
  const s = data.stats || {};
  const h = data.health || {};

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Control Plane"
        title="Super Admin Overview"
        subtitle="Monitor tenant companies, license expirations, verified SaaS revenue, and system health."
        actions={
          <Link to="/admin/companies" className="btn-primary">
            <Building2 className="h-4 w-4" />
            Manage Companies
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Companies"
          value={s.totalCompanies || 0}
          hint={`${s.activeCompanies || 0} active · ${s.trialCompanies || 0} trial`}
          icon={Building2}
          tone="navy"
        />
        <StatCard
          label="Suspended / Expired"
          value={(s.suspendedCompanies || 0) + (s.expiredCompanies || 0)}
          hint={`${s.suspendedCompanies || 0} suspended · ${s.expiredCompanies || 0} expired`}
          icon={AlertTriangle}
          tone={(s.suspendedCompanies || 0) + (s.expiredCompanies || 0) > 0 ? 'red' : 'green'}
        />
        <StatCard
          label="Verified Revenue"
          value={fmtMoney(s.totalRevenue || 0, 'PKR')}
          hint="All-time verified subscriptions"
          icon={Wallet}
          tone="green"
        />
        <StatCard
          label="Platform Usage"
          value={s.totalUsers || 0}
          hint={`${s.totalPOs || 0} purchase orders across tenants`}
          icon={Users}
          tone="blue"
        />
      </div>

      {/* Expiring Soon Alert */}
      {(data.expiringSoon || []).length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            Licenses Expiring Within 7 Days ({data.expiringSoon.length})
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {data.expiringSoon.map((c) => (
              <Link
                key={c._id}
                to="/admin/companies"
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100/60"
              >
                {c.name} · {daysUntil(c.licenseExpiry)}d left
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="card-padded lg:col-span-8">
          <h2 className="text-sm font-semibold text-slate-900">Monthly Verified Revenue</h2>
          <p className="mb-4 text-xs text-slate-500">Subscription payments verified by Super Admin</p>
          {(data.monthlyRevenue || []).length === 0 ? (
            <EmptyState icon={Wallet} title="No revenue recorded yet" description="Renew or verify a company subscription payment to populate this chart." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyRevenue}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => fmtMoney(v, 'PKR')} />
                  <Bar dataKey="revenue" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-padded lg:col-span-4 space-y-4">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">System Health</h2>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">API Status</span>
              <span className="font-semibold text-emerald-700 capitalize">{h.api || 'healthy'}</span>
            </div>
            <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">Database</span>
              <span className={`font-semibold capitalize ${h.database === 'connected' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {h.database || 'unknown'}
              </span>
            </div>
            <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">Uptime</span>
              <span className="font-semibold text-slate-800 tabular-nums">{Math.round((h.uptimeSeconds || 0) / 60)} min</span>
            </div>
            <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">Memory (RSS)</span>
              <span className="font-semibold text-slate-800 tabular-nums">{h.memoryMB || 0} MB</span>
            </div>
            <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">Node Runtime</span>
              <span className="font-mono font-semibold text-slate-800">{h.nodeVersion || '—'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Companies</h2>
            <Link to="/admin/companies" className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data.recentCompanies || []).length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400">No tenant companies yet.</p>
            ) : (
              data.recentCompanies.map((c) => (
                <div key={c._id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-slate-500">
                      <span className="font-mono">{c.slug}</span> · {c.planName} · Expires {fmtDate(c.licenseExpiry)}
                    </div>
                  </div>
                  <StatusBadge status={c.isActive ? c.subscriptionStatus : 'suspended'} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Verified Payments</h2>
            <Link to="/admin/payments" className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data.recentPayments || []).length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400">No payments recorded yet.</p>
            ) : (
              data.recentPayments.map((p) => (
                <div key={p._id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{p.company?.name || 'Company'}</div>
                    <div className="text-slate-500">
                      {fmtDate(p.paidAt || p.createdAt)} · <span className="capitalize">{p.billingCycle}</span>
                    </div>
                  </div>
                  <span className="font-bold text-emerald-700 tabular-nums">{fmtMoney(p.amount, p.currency || 'PKR')}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
