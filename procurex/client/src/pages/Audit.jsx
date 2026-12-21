import { useEffect, useState } from 'react';
import { ShieldCheck, Search, RefreshCw } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, EmptyState, LoadingState } from '../components/UI';
import { fmtDateTime, roleLabel } from '../utils';

export default function Audit() {
  const { user } = useAuth();
  const toast = useToast();
  const isSuper = Boolean(user?.isPlatformAdmin || user?.role === 'super_admin');

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [entity, setEntity] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (entity) qs.set('entity', entity);
      qs.set('limit', '150');
      const { data } = await api.get(`/audit-logs?${qs.toString()}`);
      setLogs(data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [entity]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isSuper ? 'Platform Security' : 'Compliance'}
        title={isSuper ? 'Platform Audit Log' : 'Audit Trail'}
        subtitle={
          isSuper
            ? 'Immutable record of administrative, billing, and tenant security actions across all companies.'
            : 'Immutable record of approvals, orders, payments, and configuration changes inside your workspace.'
        }
        actions={
          <button type="button" className="btn-secondary" onClick={load}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="relative flex-1"
        >
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search actor, summary, action, or document..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </form>
        <select className="input sm:w-52" value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">All Entities</option>
          <option value="Requisition">Requisition</option>
          <option value="Quotation">Quotation</option>
          <option value="PurchaseOrder">Purchase Order</option>
          <option value="GoodsReceipt">Goods Receipt</option>
          <option value="Invoice">Invoice</option>
          <option value="VendorPayment">Vendor Payment</option>
          <option value="Vendor">Vendor</option>
          <option value="User">User</option>
          <option value="Company">Company</option>
          <option value="Subscription">Subscription</option>
          <option value="ApprovalPolicy">Approval Policy</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading audit records..." />
      ) : logs.length === 0 ? (
        <div className="card">
          <EmptyState icon={ShieldCheck} title="No audit events found" description="Try clearing your search or entity filter." />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Timestamp</th>
                  {isSuper && <th className="table-th">Company</th>}
                  <th className="table-th">Actor</th>
                  <th className="table-th">Action</th>
                  <th className="table-th">Entity</th>
                  <th className="table-th">Summary</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l._id} className="table-row">
                    <td className="table-td whitespace-nowrap text-xs text-slate-500">{fmtDateTime(l.createdAt)}</td>
                    {isSuper && (
                      <td className="table-td text-xs font-medium text-slate-700">
                        {l.company?.name || 'Platform'}
                      </td>
                    )}
                    <td className="table-td">
                      <div className="text-xs font-semibold text-slate-900">{l.actorName || 'System'}</div>
                      <div className="text-[11px] text-slate-400">{roleLabel(l.actorRole)}</div>
                    </td>
                    <td className="table-td">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                        {l.action}
                      </span>
                    </td>
                    <td className="table-td text-xs">
                      <div className="font-medium text-slate-800">{l.entity}</div>
                      {l.entityLabel && <div className="text-[11px] text-blue-700">{l.entityLabel}</div>}
                    </td>
                    <td className="table-td text-xs text-slate-700">{l.summary}</td>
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
