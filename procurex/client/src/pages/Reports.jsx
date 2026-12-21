import { useEffect, useState } from 'react';
import {
  Wallet,
  ShoppingCart,
  Building2,
  AlertTriangle,
  Clock,
  Download,
  FileText,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, StatCard, LoadingState, EmptyState } from '../components/UI';
import { fmtMoney, hasRole } from '../utils';

const COLORS = ['#1d4ed8', '#0f1f3d', '#059669', '#d97706', '#dc2626', '#7c3aed'];

export default function Reports() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';
  const canExport = hasRole(user, ['finance_manager', 'company_admin', 'procurement_officer']);

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const { data: res } = await api.get(`/reports/summary?${qs.toString()}`);
      setData(res);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const downloadCsv = async () => {
    try {
      const response = await api.get('/reports/export/purchase-orders', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ledger-procurex-purchase-orders.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Purchase orders CSV downloaded');
    } catch {
      toast.error('Failed to export CSV');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="Reports & Spend Insights"
        subtitle="Track procurement spending, vendor distribution, department budgets, and 3-way match compliance."
        actions={
          canExport && (
            <button type="button" className="btn-secondary" onClick={downloadCsv}>
              <Download className="h-4 w-4" />
              Export POs (CSV)
            </button>
          )
        }
      />

      {/* Date Range Filter */}
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="label">From Date</label>
          <input type="date" className="input w-44" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="label">To Date</label>
          <input type="date" className="input w-44" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button type="button" className="btn-primary" onClick={load}>
          Apply Filter
        </button>
        {(from || to) && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setFrom('');
              setTo('');
              setTimeout(load, 0);
            }}
          >
            Clear
          </button>
        )}
      </div>

      {loading || !data ? (
        <LoadingState label="Computing procurement analytics..." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total Spend" value={fmtMoney(data.totalSpend || 0, currency)} hint={`${data.poCount || 0} purchase orders`} icon={Wallet} tone="navy" />
            <StatCard label="Active Vendors" value={data.vendorCount || 0} hint="Approved suppliers" icon={Building2} tone="blue" />
            <StatCard label="Avg Approval Time" value={`${data.avgApprovalCycleHours || 0} hrs`} hint={`${data.pendingRequisitions || 0} PR(s) pending`} icon={Clock} tone="green" />
            <StatCard
              label="Exceptions"
              value={(data.grnDiscrepancies || 0) + (data.invoiceMismatches || 0)}
              hint={`${data.grnDiscrepancies || 0} GRN · ${data.invoiceMismatches || 0} invoice mismatch`}
              icon={AlertTriangle}
              tone={data.invoiceMismatches > 0 || data.grnDiscrepancies > 0 ? 'red' : 'green'}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Monthly Spend */}
            <div className="card-padded">
              <h2 className="text-sm font-semibold text-slate-900">Monthly Spend Trend</h2>
              <p className="mb-4 text-xs text-slate-500">Purchase order volume across months</p>
              {(data.monthlySpend || []).length === 0 ? (
                <EmptyState icon={Wallet} title="No monthly spend data" />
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

            {/* Payment Breakdown */}
            <div className="card-padded">
              <h2 className="text-sm font-semibold text-slate-900">Invoice Payment Status</h2>
              <p className="mb-4 text-xs text-slate-500">Distribution of vendor invoice totals</p>
              {(data.paymentStats || []).length === 0 ? (
                <EmptyState icon={FileText} title="No invoice data" />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.paymentStats.map((s) => ({ name: String(s.status || '').replace(/_/g, ' '), value: s.amount || s.count }))}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={82}
                        label={false}
                      >
                        {data.paymentStats.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => fmtMoney(v, currency)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* By Vendor */}
            <div className="card overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">Spend by Vendor</h2>
              </div>
              {(data.byVendor || []).length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">No vendor spend recorded.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="table-head">
                    <tr>
                      <th className="table-th">Vendor</th>
                      <th className="table-th text-right">Orders</th>
                      <th className="table-th text-right">Spend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byVendor.map((v, i) => (
                      <tr key={i} className="table-row">
                        <td className="table-td font-medium text-slate-900">{v.vendor}</td>
                        <td className="table-td text-right tabular-nums">{v.orders}</td>
                        <td className="table-td text-right font-semibold tabular-nums">{fmtMoney(v.spend, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* By Department */}
            <div className="card overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">Spend by Department</h2>
              </div>
              {(data.byDepartment || []).length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">No department spend recorded.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="table-head">
                    <tr>
                      <th className="table-th">Department</th>
                      <th className="table-th text-right">Approved PRs</th>
                      <th className="table-th text-right">Spend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byDepartment.map((d, i) => (
                      <tr key={i} className="table-row">
                        <td className="table-td font-medium text-slate-900">{d.department}</td>
                        <td className="table-td text-right tabular-nums">{d.count}</td>
                        <td className="table-td text-right font-semibold tabular-nums">{fmtMoney(d.spend, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
