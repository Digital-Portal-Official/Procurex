import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  CheckSquare,
  ShoppingCart,
  AlertTriangle,
  Wallet,
  PackageCheck,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, StatCard, LoadingState, EmptyState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtDateTime, fmtMoney, hasRole, roleLabel } from '../utils';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const currency = user?.company?.currency || 'PKR';

  useEffect(() => {
    api
      .get('/reports/dashboard')
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading workspace overview..." />;
  const s = data?.stats || {};
  const canSeeSpend = hasRole(user, ['company_admin', 'finance_manager', 'approver', 'procurement_officer']);
  const canApprove = hasRole(user, ['company_admin', 'approver', 'finance_manager']);
  const canRequest = hasRole(user, ['company_admin', 'requester']);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={roleLabel(user?.role)}
        title={`Welcome back, ${user?.name?.split(' ')[0] || 'User'}`}
        subtitle={`Live overview for ${user?.company?.name || 'your workspace'}.`}
        actions={
          <>
            {canRequest && (
              <Link to="/requisitions" className="btn-primary">
                <Plus className="h-4 w-4" />
                New Requisition
              </Link>
            )}
            {canApprove && s.myPendingApprovals > 0 && (
              <Link to="/approvals" className="btn-navy">
                <CheckSquare className="h-4 w-4" />
                Review Approvals ({s.myPendingApprovals})
              </Link>
            )}
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Pending Requisitions"
          value={s.pendingRequisitions || 0}
          hint={`${s.approvedRequisitions || 0} approved · ${s.rejectedRequisitions || 0} rejected`}
          icon={FileText}
          tone="amber"
        />
        {canApprove ? (
          <StatCard
            label="My Pending Approvals"
            value={s.myPendingApprovals || 0}
            hint="Waiting for your decision"
            icon={CheckSquare}
            tone="blue"
          />
        ) : (
          <StatCard
            label="Open Purchase Orders"
            value={s.openPurchaseOrders || 0}
            hint={`${s.receivedPurchaseOrders || 0} received`}
            icon={ShoppingCart}
            tone="blue"
          />
        )}
        {canSeeSpend ? (
          <StatCard
            label="Total Procurement Spend"
            value={fmtMoney(s.totalSpend || 0, currency)}
            hint={`${s.poCount || 0} active purchase orders`}
            icon={Wallet}
            tone="navy"
          />
        ) : (
          <StatCard
            label="GRN Discrepancies"
            value={s.grnDiscrepancies || 0}
            hint="Deliveries with damaged/missing items"
            icon={PackageCheck}
            tone={s.grnDiscrepancies > 0 ? 'red' : 'green'}
          />
        )}
        {hasRole(user, ['company_admin', 'finance_manager']) ? (
          <StatCard
            label="Invoice Mismatches"
            value={s.invoiceMismatches || 0}
            hint={`${s.invoicesOnHold || 0} payment(s) currently on hold`}
            icon={AlertTriangle}
            tone={s.invoiceMismatches > 0 ? 'red' : 'green'}
          />
        ) : (
          <StatCard
            label="Open Purchase Orders"
            value={s.openPurchaseOrders || 0}
            hint={`${s.grnDiscrepancies || 0} delivery discrepancy(ies)`}
            icon={ShoppingCart}
            tone="green"
          />
        )}
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {canSeeSpend && (
          <div className="card-padded lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Monthly Procurement Spend</h2>
                <p className="text-xs text-slate-500">Purchase order totals by month</p>
              </div>
              <Link to="/reports" className="text-xs font-medium text-blue-700 hover:underline">
                View full reports
              </Link>
            </div>
            {(data?.monthlySpend || []).length === 0 ? (
              <EmptyState icon={Wallet} title="No spend data yet" description="Spend trends appear automatically once purchase orders are issued." />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlySpend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => fmtMoney(v, currency)} />
                    <Bar dataKey="spend" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        <div className={`card-padded ${canSeeSpend ? 'lg:col-span-5' : 'lg:col-span-12'}`}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
            <Link to="/activity" className="text-xs font-medium text-blue-700 hover:underline">
              View all
            </Link>
          </div>
          {(data?.recentActivity || []).length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">No recent activity recorded.</p>
          ) : (
            <div className="space-y-3">
              {data.recentActivity.map((log, i) => (
                <div key={log._id || i} className="flex items-start gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-snug text-slate-700">{log.summary || log.action}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {log.actorName} · {fmtDateTime(log.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Requisitions Table */}
      {hasRole(user, ['company_admin', 'requester', 'approver', 'procurement_officer', 'finance_manager']) && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Requisitions</h2>
            <Link to="/requisitions" className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">PR #</th>
                  <th className="table-th">Title</th>
                  <th className="table-th">Requester</th>
                  <th className="table-th">Priority</th>
                  <th className="table-th">Date</th>
                  <th className="table-th text-right">Total</th>
                  <th className="table-th">Status</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recentRequisitions || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">
                      No requisitions yet.
                    </td>
                  </tr>
                ) : (
                  data.recentRequisitions.map((r) => (
                    <tr key={r._id} className="table-row">
                      <td className="table-td font-mono text-xs font-semibold text-blue-700">{r.requisitionNumber || '—'}</td>
                      <td className="table-td font-medium text-slate-900">{r.title}</td>
                      <td className="table-td">{r.requester?.name || '—'}</td>
                      <td className="table-td"><StatusBadge status={r.priority || 'medium'} /></td>
                      <td className="table-td text-xs text-slate-500">{fmtDate(r.createdAt)}</td>
                      <td className="table-td text-right font-medium tabular-nums">{fmtMoney(r.total, currency)}</td>
                      <td className="table-td"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
