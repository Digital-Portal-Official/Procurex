import { useEffect, useState } from 'react';
import { CreditCard, Search, Wallet } from 'lucide-react';
import api from '../../api';
import { useToast } from '../../context/ToastContext';
import { PageHeader, StatCard, EmptyState, LoadingState } from '../../components/UI';
import StatusBadge from '../../components/StatusBadge';
import { fmtDate, fmtMoney } from '../../utils';

export default function AdminPayments() {
  const toast = useToast();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api
      .get('/super-admin/payments')
      .then((r) => setPayments(r.data || []))
      .catch((err) => toast.error(err.response?.data?.message || 'Failed to load payments'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = payments.filter((p) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      String(p.company?.name || '').toLowerCase().includes(q) ||
      String(p.referenceNumber || '').toLowerCase().includes(q) ||
      String(p.plan?.name || '').toLowerCase().includes(q)
    );
  });

  const totalVerified = filtered
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SaaS Billing"
        title="Payments & Renewals"
        subtitle="Audit trail of manually verified company subscription payments and license extensions."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Verified Revenue (Filtered)" value={fmtMoney(totalVerified, 'PKR')} icon={Wallet} tone="green" />
        <StatCard label="Total Payment Records" value={filtered.length} icon={CreditCard} tone="navy" />
      </div>

      <div className="card p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search company, plan, or reference #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading payment ledger..." />
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState icon={CreditCard} title="No payment records" description="Verified renewals recorded in the Companies screen appear here." />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Date</th>
                  <th className="table-th">Company</th>
                  <th className="table-th">Plan / Cycle</th>
                  <th className="table-th">Method / Ref</th>
                  <th className="table-th">Coverage</th>
                  <th className="table-th text-right">Amount</th>
                  <th className="table-th">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p._id} className="table-row">
                    <td className="table-td text-xs whitespace-nowrap">{fmtDate(p.paidAt || p.createdAt)}</td>
                    <td className="table-td font-semibold text-slate-900">{p.company?.name || '—'}</td>
                    <td className="table-td text-xs">
                      <div>{p.plan?.name || 'Standard'}</div>
                      <div className="capitalize text-slate-400">{p.billingCycle}</div>
                    </td>
                    <td className="table-td text-xs">
                      <div className="capitalize">{String(p.paymentMethod || '').replace(/_/g, ' ')}</div>
                      <div className="font-mono text-slate-500">{p.referenceNumber || '—'}</div>
                    </td>
                    <td className="table-td text-xs text-slate-500 whitespace-nowrap">
                      {fmtDate(p.periodStart)} → {fmtDate(p.periodEnd)}
                    </td>
                    <td className="table-td text-right font-bold tabular-nums text-emerald-700">
                      {fmtMoney(p.amount, p.currency || 'PKR')}
                    </td>
                    <td className="table-td"><StatusBadge status={p.status === 'verified' ? 'paid' : p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
