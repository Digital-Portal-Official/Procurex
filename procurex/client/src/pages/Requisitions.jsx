import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, FileText, Trash2, Eye, RotateCcw } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtDateTime, fmtMoney, hasRole, roleLabel } from '../utils';

const emptyLine = () => ({ productId: '', qty: 1, description: '' });
const emptyForm = () => ({
  title: '',
  departmentId: '',
  priority: 'medium',
  requiredDate: '',
  justification: '',
  items: [emptyLine()],
});

export default function Requisitions() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';
  const canCreate = hasRole(user, ['requester', 'company_admin']);

  const [list, setList] = useState([]);
  const [products, setProducts] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [rRes, pRes, dRes, polRes] = await Promise.all([
        api.get('/requisitions'),
        api.get('/products', { params: { activeOnly: 'true' } }),
        api.get('/departments', { params: { activeOnly: 'true' } }),
        api.get('/approval-policies'),
      ]);
      setList(rRes.data);
      setProducts(pRes.data);
      setDepartments(dRes.data);
      setPolicies(polRes.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load requisitions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const productById = new Map(products.map((p) => [p._id, p]));
  const subtotal = form.items.reduce((sum, l) => sum + Number(l.qty || 0) * Number(productById.get(l.productId)?.price || 0), 0);
  const taxTotal = form.items.reduce((sum, l) => {
    const p = productById.get(l.productId);
    return sum + (Number(l.qty || 0) * Number(p?.price || 0) * Number(p?.taxRate || 0)) / 100;
  }, 0);
  const total = subtotal + taxTotal;

  const matchedPolicy = policies.find(
    (p) => total >= Number(p.minAmount) && (p.maxAmount === null || p.maxAmount === undefined || total <= Number(p.maxAmount))
  ) || policies[policies.length - 1];

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/requisitions', form);
      toast.success('Requisition submitted for approval');
      setForm(emptyForm());
      setShowCreate(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit requisition');
    } finally {
      setBusy(false);
    }
  };

  const resubmit = async (r) => {
    try {
      await api.post(`/requisitions/${r._id}/resubmit`, { justification: r.justification });
      toast.success('Requisition resubmitted for approval');
      setSelected(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not resubmit');
    }
  };

  const filtered = list.filter((r) => {
    if (statusFilter && r.status !== statusFilter) return false;
    return `${r.requisitionNumber} ${r.title} ${r.department} ${r.requester?.name}`.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Procurement"
        title="Purchase Requisitions"
        subtitle="Create, submit, and track internal purchase requests through multi-level approvals."
        actions={
          canCreate && (
            <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" /> New Requisition
            </button>
          )
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input className="input pl-9" placeholder="Search PR#, title, department..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="input w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="ordered">Ordered</option>
            </select>
          </div>
          <span className="text-xs text-slate-500">{filtered.length} record(s)</span>
        </div>

        {loading ? (
          <LoadingState />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No requisitions found"
            description="Raise a purchase requisition to kick off the approval and procurement cycle."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">PR #</th>
                  <th className="table-th">Title & Dept</th>
                  <th className="table-th">Requester</th>
                  <th className="table-th">Priority</th>
                  <th className="table-th">Date</th>
                  <th className="table-th text-right">Total</th>
                  <th className="table-th">Approvals</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">View</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r._id} className="table-row">
                    <td className="table-td font-mono text-xs font-semibold text-blue-700">{r.requisitionNumber || '—'}</td>
                    <td className="table-td">
                      <div className="font-medium text-slate-900">{r.title}</div>
                      <div className="text-xs text-slate-500">{r.department || 'General'}</div>
                    </td>
                    <td className="table-td">{r.requester?.name || '—'}</td>
                    <td className="table-td"><StatusBadge status={r.priority || 'medium'} /></td>
                    <td className="table-td text-xs text-slate-500">{fmtDate(r.createdAt)}</td>
                    <td className="table-td text-right font-medium tabular-nums">{fmtMoney(r.total, currency)}</td>
                    <td className="table-td">
                      <div className="flex items-center gap-1">
                        {(r.approvals || []).map((a) => (
                          <span
                            key={a.level}
                            title={`L${a.level} ${roleLabel(a.role)}: ${a.status}`}
                            className={`h-2 w-6 rounded-full ${
                              a.status === 'approved'
                                ? 'bg-emerald-500'
                                : a.status === 'rejected'
                                  ? 'bg-rose-500'
                                  : a.status === 'escalated'
                                    ? 'bg-purple-500'
                                    : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                    </td>
                    <td className="table-td"><StatusBadge status={r.status} /></td>
                    <td className="table-td text-right">
                      <button type="button" className="btn-ghost" onClick={() => setSelected(r)}>
                        <Eye className="h-3.5 w-3.5" /> Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Requisition Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="New Purchase Requisition" subtitle="Prices are verified automatically from the company product catalog." maxWidth="max-w-3xl">
        {products.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            <p className="font-semibold">No active products in the catalog yet.</p>
            <p className="mt-1 text-xs">Ask your Procurement Officer, Finance Manager, or Company Admin to add items in the Product Catalog first.</p>
            {hasRole(user, ['company_admin', 'procurement_officer', 'finance_manager']) && (
              <Link to="/products" className="btn-primary mt-3">Go to Product Catalog</Link>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Requisition Title *</label>
                <input className="input" required placeholder="e.g. Office Keyboards & Monitors" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <label className="label">Department</label>
                <select className="input" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                  <option value="">Select department</option>
                  {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Priority</label>
                <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="label">Required Delivery Date</label>
                <input className="input" type="date" value={form.requiredDate} onChange={(e) => setForm({ ...form, requiredDate: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="label">Purchase Justification</label>
              <textarea className="input min-h-[64px]" placeholder="Explain why these items are needed..." value={form.justification} onChange={(e) => setForm({ ...form, justification: e.target.value })} />
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="hidden grid-cols-12 gap-2 text-[11px] font-semibold uppercase text-slate-500 sm:grid">
                <div className="col-span-5">Catalog Item</div>
                <div className="col-span-2">Qty</div>
                <div className="col-span-2 text-right">Unit Price</div>
                <div className="col-span-2 text-right">Line Total</div>
                <div className="col-span-1" />
              </div>
              {form.items.map((line, idx) => {
                const p = productById.get(line.productId);
                const lineVal = Number(line.qty || 0) * Number(p?.price || 0);
                return (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2">
                    <select
                      className="input col-span-12 sm:col-span-5"
                      required
                      value={line.productId}
                      onChange={(e) => setForm((f) => ({ ...f, items: f.items.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)) }))}
                    >
                      <option value="">Select item...</option>
                      {products.map((prod) => (
                        <option key={prod._id} value={prod._id}>{prod.name} — {fmtMoney(prod.price, currency)} / {prod.unit}</option>
                      ))}
                    </select>
                    <input
                      className="input col-span-4 sm:col-span-2"
                      type="number"
                      min="1"
                      required
                      value={line.qty}
                      onChange={(e) => setForm((f) => ({ ...f, items: f.items.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)) }))}
                    />
                    <div className="col-span-4 text-right text-xs text-slate-600 tabular-nums sm:col-span-2">
                      {fmtMoney(p?.price || 0, currency)}
                    </div>
                    <div className="col-span-3 text-right text-xs font-semibold text-slate-900 tabular-nums sm:col-span-2">
                      {fmtMoney(lineVal, currency)}
                    </div>
                    <button
                      type="button"
                      disabled={form.items.length === 1}
                      onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))}
                      className="col-span-1 flex justify-end text-rose-500 hover:text-rose-700 disabled:opacity-30"
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                className="btn-ghost text-xs text-blue-700"
                onClick={() => setForm((f) => ({ ...f, items: [...f.items, emptyLine()] }))}
              >
                + Add another item
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 text-sm">
              <div className="text-xs text-slate-500">
                Required workflow:{' '}
                <strong className="text-slate-800">
                  {matchedPolicy
                    ? matchedPolicy.levels.map((l) => roleLabel(l.role)).join(' → ')
                    : 'Standard Approval'}
                </strong>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Subtotal {fmtMoney(subtotal, currency)} + Tax {fmtMoney(taxTotal, currency)}</div>
                <div className="text-lg font-bold text-[#0f1f3d] tabular-nums">Total: {fmtMoney(total, currency)}</div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Submitting...' : 'Submit Requisition'}</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Detail Modal */}
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={`${selected?.requisitionNumber || ''} — ${selected?.title || ''}`} maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <div>
                <span className="text-slate-500">Requester:</span> <strong>{selected.requester?.name}</strong> ·{' '}
                <span className="text-slate-500">Dept:</span> <strong>{selected.department || 'General'}</strong> ·{' '}
                <span className="text-slate-500">Required:</span> <strong>{fmtDate(selected.requiredDate)}</strong>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            {selected.justification && (
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Justification</h4>
                <p className="text-sm text-slate-700">{selected.justification}</p>
              </div>
            )}

            <table className="w-full text-xs">
              <thead className="table-head">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Unit Price</th>
                  <th className="px-3 py-2 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((i, idx) => (
                  <tr key={idx} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-900">{i.item}</td>
                    <td className="px-3 py-2 text-right">{i.qty} {i.unit}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmtMoney(i.unitPrice, currency)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{fmtMoney(i.qty * i.unitPrice, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="text-right text-base font-bold text-[#0f1f3d] tabular-nums">
              Total: {fmtMoney(selected.total, currency)}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Approval Steps</h4>
              <div className="space-y-2">
                {selected.approvals.map((a) => (
                  <div key={a.level} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs">
                    <div>
                      <strong>Level {a.level}</strong> — {a.label || roleLabel(a.role)} ({roleLabel(a.role)})
                      {a.approverName && <span className="ml-2 text-slate-500">by {a.approverName}</span>}
                      {a.comment && <p className="mt-0.5 text-slate-600 italic">"{a.comment}"</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      {a.at && <span className="text-[11px] text-slate-400">{fmtDateTime(a.at)}</span>}
                      <StatusBadge status={a.status} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {selected.status === 'rejected' && canCreate && (
              <div className="flex justify-end border-t border-slate-200 pt-4">
                <button type="button" className="btn-primary" onClick={() => resubmit(selected)}>
                  <RotateCcw className="h-4 w-4" /> Resubmit for Approval
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
