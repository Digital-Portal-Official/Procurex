import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ShoppingCart,
  Plus,
  Search,
  ArrowLeft,
  Printer,
  Send,
  XCircle,
  CheckCircle2,
  PackageCheck,
  Receipt,
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, ConfirmDialog, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtMoney, hasRole } from '../utils';

export default function PurchaseOrders() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';
  const canCreate = hasRole(user, ['procurement_officer', 'finance_manager', 'company_admin']);

  const [list, setList] = useState([]);
  const [approvedReqs, setApprovedReqs] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Detail state
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    requisitionId: '',
    vendorId: '',
    quotationId: '',
    paymentTerms: 'Net 30',
    expectedDeliveryDate: '',
    deliveryAddress: user?.company?.settings?.deliveryAddress || '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const loadList = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      const { data } = await api.get(`/purchase-orders?${params.toString()}`);
      setList(data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load purchase orders');
    } finally {
      setLoading(false);
    }
  };

  const loadCreationRefs = async () => {
    if (!canCreate) return;
    try {
      const [rRes, vRes, qRes] = await Promise.all([
        api.get('/requisitions?status=approved'),
        api.get('/vendors?status=active'),
        api.get('/quotations'),
      ]);
      setApprovedReqs(rRes.data || []);
      setVendors(vRes.data || []);
      setQuotations(qRes.data || []);
    } catch {
      // silent
    }
  };

  const loadDetail = async (poId) => {
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/purchase-orders/${poId}`);
      setDetail(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load purchase order');
      navigate('/purchase-orders');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (id) loadDetail(id);
    else {
      setDetail(null);
      loadList();
    }
  }, [id, statusFilter]);

  useEffect(() => {
    if (createOpen) loadCreationRefs();
  }, [createOpen]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadList();
  };

  const handleReqPick = (requisitionId) => {
    const selectedQuote = quotations.find(
      (q) => String(q.requisition?._id || q.requisition) === requisitionId && q.status === 'selected'
    );
    setForm((p) => ({
      ...p,
      requisitionId,
      quotationId: selectedQuote?._id || '',
      vendorId: selectedQuote?.vendor?._id || p.vendorId,
      paymentTerms: selectedQuote?.paymentTerms || p.paymentTerms,
    }));
  };

  const createPO = async (e) => {
    e.preventDefault();
    if (!form.requisitionId || !form.vendorId) {
      toast.error('Requisition and vendor are required.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/purchase-orders', form);
      toast.success(`Purchase order ${data.poNumber} created`);
      setCreateOpen(false);
      setForm({
        requisitionId: '',
        vendorId: '',
        quotationId: '',
        paymentTerms: 'Net 30',
        expectedDeliveryDate: '',
        deliveryAddress: user?.company?.settings?.deliveryAddress || '',
        notes: '',
      });
      navigate(`/purchase-orders/${data._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create purchase order');
    } finally {
      setSaving(false);
    }
  };

  const updatePOStatus = async () => {
    if (!confirmStatus || !detail?.po) return;
    setUpdatingStatus(true);
    try {
      await api.patch(`/purchase-orders/${detail.po._id}/status`, { status: confirmStatus });
      toast.success(`PO marked as ${confirmStatus}`);
      setConfirmStatus(null);
      await loadDetail(detail.po._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Detail View
  if (id) {
    if (detailLoading || !detail) return <LoadingState label="Loading purchase order..." />;
    const { po, grns = [], invoices = [], payments = [] } = detail;

    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link to="/purchase-orders" className="btn-ghost -ml-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Purchase Orders
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print PO
            </button>
            {canCreate && po.status === 'open' && (
              <button type="button" className="btn-primary" onClick={() => setConfirmStatus('sent')}>
                <Send className="h-4 w-4" />
                Mark Sent
              </button>
            )}
            {canCreate && ['received', 'partially_received'].includes(po.status) && (
              <button type="button" className="btn-navy" onClick={() => setConfirmStatus('closed')}>
                <CheckCircle2 className="h-4 w-4" />
                Close PO
              </button>
            )}
            {canCreate && ['open', 'sent'].includes(po.status) && (
              <button type="button" className="btn-danger" onClick={() => setConfirmStatus('cancelled')}>
                <XCircle className="h-4 w-4" />
                Cancel
              </button>
            )}
            {hasRole(user, ['storekeeper', 'finance_manager', 'company_admin']) &&
              !['cancelled', 'closed', 'received'].includes(po.status) && (
                <Link to={`/grns?poId=${po._id}`} className="btn-success">
                  <PackageCheck className="h-4 w-4" />
                  Record GRN
                </Link>
              )}
            {hasRole(user, ['finance_manager', 'company_admin']) && po.status !== 'cancelled' && (
              <Link to={`/invoices?poId=${po._id}`} className="btn-secondary">
                <Receipt className="h-4 w-4" />
                Enter Invoice
              </Link>
            )}
          </div>
        </div>

        {/* Printable Purchase Order Sheet */}
        <div className="card print-sheet p-6 sm:p-8 space-y-6">
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Purchase Order</p>
              <h1 className="mt-1 font-mono text-2xl font-bold text-slate-900">{po.poNumber}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={po.status} />
                {po.requisition?.requisitionNumber && (
                  <span className="text-xs text-slate-500">Ref: {po.requisition.requisitionNumber}</span>
                )}
                {po.quotation?.rfqNumber && (
                  <span className="text-xs text-slate-500">· Quote: {po.quotation.rfqNumber}</span>
                )}
              </div>
            </div>
            <div className="text-left sm:text-right text-sm text-slate-600">
              <div className="font-bold text-slate-900">{user?.company?.name}</div>
              <div>Issued: {fmtDate(po.createdAt)}</div>
              {po.expectedDeliveryDate && <div>Expected: {fmtDate(po.expectedDeliveryDate)}</div>}
              <div>Payment Terms: {po.paymentTerms || 'Net 30'}</div>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-4 text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Vendor</p>
              <p className="mt-1 font-bold text-slate-900">{po.vendor?.name}</p>
              {po.vendor?.contactPerson && <p className="text-slate-600">{po.vendor.contactPerson}</p>}
              {po.vendor?.email && <p className="text-xs text-slate-500">{po.vendor.email}</p>}
              {po.vendor?.phone && <p className="text-xs text-slate-500">{po.vendor.phone}</p>}
              {po.vendor?.address && <p className="mt-1 text-xs text-slate-500">{po.vendor.address}</p>}
            </div>
            <div className="rounded-lg bg-slate-50 p-4 text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Delivery & Authorization</p>
              <p className="mt-1 text-slate-800">{po.deliveryAddress || 'Company main receiving warehouse'}</p>
              <p className="mt-2 text-xs text-slate-500">Created by: {po.createdBy?.name || '—'}</p>
              {po.authorizedBy?.name && <p className="text-xs text-slate-500">Authorized by: {po.authorizedBy.name}</p>}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="table-head">
                <tr>
                  <th className="table-th">#</th>
                  <th className="table-th">Item</th>
                  <th className="table-th text-right">Qty</th>
                  <th className="table-th text-right">Unit Price</th>
                  <th className="table-th text-right">Tax %</th>
                  <th className="table-th text-right">Line Total</th>
                </tr>
              </thead>
              <tbody>
                {(po.items || []).map((item, idx) => {
                  const sub = Number(item.qty) * Number(item.unitPrice);
                  const lineTotal = sub + (sub * Number(item.taxRate || 0)) / 100;
                  return (
                    <tr key={item.lineId || idx} className="table-row">
                      <td className="table-td text-xs text-slate-400">{idx + 1}</td>
                      <td className="table-td">
                        <div className="font-medium text-slate-900">{item.item}</div>
                        {item.description && <div className="text-xs text-slate-500">{item.description}</div>}
                      </td>
                      <td className="table-td text-right tabular-nums">
                        {item.qty} {item.unit}
                      </td>
                      <td className="table-td text-right tabular-nums">{fmtMoney(item.unitPrice, po.currency || currency)}</td>
                      <td className="table-td text-right tabular-nums">{item.taxRate || 0}%</td>
                      <td className="table-td text-right font-semibold tabular-nums">{fmtMoney(lineTotal, po.currency || currency)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-lg text-xs text-slate-500 space-y-1">
              {po.notes && (
                <p><span className="font-semibold text-slate-700">Notes:</span> {po.notes}</p>
              )}
              {po.terms && (
                <p><span className="font-semibold text-slate-700">Terms:</span> {po.terms}</p>
              )}
            </div>
            <div className="w-full sm:w-72 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{fmtMoney(po.subtotal, po.currency || currency)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span className="tabular-nums">{fmtMoney(po.taxTotal, po.currency || currency)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">{fmtMoney(po.total, po.currency || currency)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Linked GRNs & Invoices */}
        <div className="no-print grid gap-6 lg:grid-cols-2">
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Goods Receipts ({grns.length})</h2>
              <Link to="/grns" className="text-xs font-medium text-blue-700 hover:underline">Manage GRNs</Link>
            </div>
            {grns.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No deliveries recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {grns.map((g) => (
                  <div key={g._id} className="px-5 py-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">{g.grnNumber}</span>
                      <StatusBadge status={g.status} />
                    </div>
                    <p className="mt-1 text-slate-500">
                      Received by {g.receivedBy?.name || '—'} on {fmtDate(g.receivedDate || g.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Invoices ({invoices.length})</h2>
              <Link to="/invoices" className="text-xs font-medium text-blue-700 hover:underline">Manage Invoices</Link>
            </div>
            {invoices.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No vendor invoices entered yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <div key={inv._id} className="px-5 py-3 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">{inv.invoiceNumber}</div>
                      <div className="text-slate-500">{fmtMoney(inv.total, inv.currency || currency)} · {fmtDate(inv.invoiceDate)}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={inv.status} />
                      <StatusBadge status={inv.paymentStatus} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {payments.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-xs text-slate-600">
                Total paid across {payments.length} payment(s):{' '}
                <span className="font-semibold text-emerald-700 tabular-nums">
                  {fmtMoney(payments.reduce((s, p) => s + Number(p.amount || 0), 0), po.currency || currency)}
                </span>
              </div>
            )}
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(confirmStatus)}
          title={`Mark ${po.poNumber} as ${confirmStatus}?`}
          message={
            confirmStatus === 'cancelled'
              ? 'This will cancel the purchase order permanently. Only orders with no goods received can be cancelled.'
              : `This updates the purchase order status to "${confirmStatus}".`
          }
          danger={confirmStatus === 'cancelled'}
          confirmLabel={confirmStatus === 'cancelled' ? 'Cancel PO' : `Mark ${confirmStatus}`}
          busy={updatingStatus}
          onConfirm={updatePOStatus}
          onCancel={() => setConfirmStatus(null)}
        />
      </div>
    );
  }

  // List View
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Procurement"
        title="Purchase Orders"
        subtitle="Issue formal orders to vendors from approved requisitions and track delivery status."
        actions={
          canCreate && (
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Purchase Order
            </button>
          )
        }
      />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <form onSubmit={handleSearch} className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search by PO number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </form>
        <select className="input sm:w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="sent">Sent</option>
          <option value="partially_received">Partially Received</option>
          <option value="received">Received</option>
          <option value="closed">Closed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading purchase orders..." />
      ) : list.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ShoppingCart}
            title="No purchase orders found"
            description="Approved requisitions can be converted into formal purchase orders for vendors."
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">PO #</th>
                  <th className="table-th">Requisition</th>
                  <th className="table-th">Vendor</th>
                  <th className="table-th">Issued</th>
                  <th className="table-th text-right">Total</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {list.map((po) => (
                  <tr key={po._id} className="table-row">
                    <td className="table-td font-mono text-xs font-semibold text-blue-700">{po.poNumber}</td>
                    <td className="table-td">
                      <div className="font-medium text-slate-900">{po.requisition?.requisitionNumber || '—'}</div>
                      <div className="text-xs text-slate-500">{po.requisition?.title}</div>
                    </td>
                    <td className="table-td font-medium text-slate-800">{po.vendor?.name || '—'}</td>
                    <td className="table-td text-xs text-slate-500">{fmtDate(po.createdAt)}</td>
                    <td className="table-td text-right font-semibold tabular-nums">{fmtMoney(po.total, po.currency || currency)}</td>
                    <td className="table-td"><StatusBadge status={po.status} /></td>
                    <td className="table-td text-right">
                      <Link to={`/purchase-orders/${po._id}`} className="btn-ghost text-xs text-blue-700">
                        Open Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Purchase Order"
        subtitle="Convert an approved requisition (and optional selected quotation) into an official PO."
        maxWidth="max-w-xl"
      >
        <form onSubmit={createPO} className="space-y-4">
          <div>
            <label className="label">Approved Requisition</label>
            <select
              className="input"
              value={form.requisitionId}
              onChange={(e) => handleReqPick(e.target.value)}
              required
            >
              <option value="">Select approved requisition...</option>
              {approvedReqs.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.requisitionNumber} — {r.title} ({fmtMoney(r.total, currency)})
                </option>
              ))}
            </select>
            {approvedReqs.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">No approved requisitions waiting for a PO.</p>
            )}
          </div>

          {form.requisitionId && (
            <div>
              <label className="label">Quotation (Optional)</label>
              <select
                className="input"
                value={form.quotationId}
                onChange={(e) => {
                  const q = quotations.find((x) => x._id === e.target.value);
                  setForm((p) => ({
                    ...p,
                    quotationId: e.target.value,
                    vendorId: q?.vendor?._id || p.vendorId,
                    paymentTerms: q?.paymentTerms || p.paymentTerms,
                  }));
                }}
              >
                <option value="">Use requisition baseline prices</option>
                {quotations
                  .filter((q) => String(q.requisition?._id || q.requisition) === form.requisitionId)
                  .map((q) => (
                    <option key={q._id} value={q._id}>
                      {q.rfqNumber} — {q.vendor?.name} ({fmtMoney(q.total, currency)}) [{q.status}]
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="label">Vendor</label>
            <select
              className="input"
              value={form.vendorId}
              onChange={(e) => setForm((p) => ({ ...p, vendorId: e.target.value }))}
              required
            >
              <option value="">Select active vendor...</option>
              {vendors.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Payment Terms</label>
              <input
                className="input"
                value={form.paymentTerms}
                onChange={(e) => setForm((p) => ({ ...p, paymentTerms: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">Expected Delivery</label>
              <input
                type="date"
                className="input"
                value={form.expectedDeliveryDate}
                onChange={(e) => setForm((p) => ({ ...p, expectedDeliveryDate: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="label">Delivery Address</label>
            <input
              className="input"
              value={form.deliveryAddress}
              onChange={(e) => setForm((p) => ({ ...p, deliveryAddress: e.target.value }))}
              placeholder="Warehouse or office receiving address"
            />
          </div>

          <div>
            <label className="label">Notes</label>
            <textarea
              className="input min-h-[70px]"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Special delivery or packaging instructions..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Issuing PO...' : 'Issue Purchase Order'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
