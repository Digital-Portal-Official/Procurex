import { useEffect, useMemo, useState } from 'react';
import { Scale, Plus, CheckCircle2, Trash2 } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtMoney, hasRole } from '../utils';

export default function Quotations() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';
  const canManage = hasRole(user, ['procurement_officer', 'company_admin']);

  const [quotes, setQuotes] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterReq, setFilterReq] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    requisitionId: '',
    vendorId: '',
    deliveryDays: 7,
    validUntil: '',
    paymentTerms: 'Net 30',
    notes: '',
    items: [],
  });
  const [saving, setSaving] = useState(false);

  const [selectModal, setSelectModal] = useState(null);
  const [justification, setJustification] = useState('');
  const [selecting, setSelecting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [qRes, rRes, vRes] = await Promise.all([
        api.get('/quotations'),
        api.get('/requisitions'),
        api.get('/vendors?status=active'),
      ]);
      setQuotes(qRes.data || []);
      setRequisitions((rRes.data || []).filter((r) => ['approved', 'ordered'].includes(r.status)));
      setVendors(vRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load quotations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleReqChange = (requisitionId) => {
    const reqDoc = requisitions.find((r) => r._id === requisitionId);
    setForm((prev) => ({
      ...prev,
      requisitionId,
      items: (reqDoc?.items || []).map((i) => ({
        lineId: i.lineId,
        product: i.product,
        category: i.category || '',
        item: i.item,
        unit: i.unit || 'pcs',
        qty: i.qty,
        unitPrice: i.unitPrice,
        taxRate: i.taxRate || 0,
      })),
    }));
  };

  const updateLine = (idx, field, value) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    }));
  };

  const removeLine = (idx) => {
    setForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
  };

  const estimatedTotal = useMemo(() => {
    return form.items.reduce((sum, i) => {
      const line = Number(i.qty || 0) * Number(i.unitPrice || 0);
      return sum + line + (line * Number(i.taxRate || 0)) / 100;
    }, 0);
  }, [form.items]);

  const submitQuote = async (e) => {
    e.preventDefault();
    if (!form.requisitionId || !form.vendorId || form.items.length === 0) {
      toast.error('Select a requisition, vendor, and at least one line item.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/quotations', {
        ...form,
        deliveryDays: Number(form.deliveryDays || 0),
        items: form.items.map((i) => ({
          ...i,
          qty: Number(i.qty),
          unitPrice: Number(i.unitPrice),
          taxRate: Number(i.taxRate || 0),
        })),
      });
      toast.success('Vendor quotation recorded');
      setCreateOpen(false);
      setForm({ requisitionId: '', vendorId: '', deliveryDays: 7, validUntil: '', paymentTerms: 'Net 30', notes: '', items: [] });
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save quotation');
    } finally {
      setSaving(false);
    }
  };

  const confirmSelection = async (e) => {
    e.preventDefault();
    if (!selectModal || !justification.trim()) return;
    setSelecting(true);
    try {
      await api.post(`/quotations/${selectModal._id}/select`, { justification: justification.trim() });
      toast.success(`Selected ${selectModal.vendor?.name || 'vendor'} quotation`);
      setSelectModal(null);
      setJustification('');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to select quotation');
    } finally {
      setSelecting(false);
    }
  };

  const visibleQuotes = filterReq
    ? quotes.filter((q) => String(q.requisition?._id || q.requisition) === filterReq)
    : quotes;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sourcing"
        title="Vendor Quotations (RFQ)"
        subtitle="Compare supplier bids for approved requisitions and document winning vendor selections."
        actions={
          canManage && (
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Record Quotation
            </button>
          )
        }
      />

      {/* Filter Bar */}
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Requisition</label>
          <select className="input w-auto min-w-[240px]" value={filterReq} onChange={(e) => setFilterReq(e.target.value)}>
            <option value="">All Requisitions</option>
            {requisitions.map((r) => (
              <option key={r._id} value={r._id}>
                {r.requisitionNumber} — {r.title}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-slate-500">{visibleQuotes.length} quotation(s) found</span>
      </div>

      {loading ? (
        <LoadingState label="Loading quotations..." />
      ) : visibleQuotes.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Scale}
            title="No quotations recorded"
            description="Record supplier quotes for approved requisitions to compare pricing, delivery days, and terms."
            action={
              canManage && (
                <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Add First Quotation
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">RFQ #</th>
                  <th className="table-th">Requisition</th>
                  <th className="table-th">Vendor</th>
                  <th className="table-th">Delivery</th>
                  <th className="table-th">Terms</th>
                  <th className="table-th text-right">Total</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleQuotes.map((q) => (
                  <tr key={q._id} className="table-row">
                    <td className="table-td font-mono text-xs font-semibold text-blue-700">{q.rfqNumber}</td>
                    <td className="table-td">
                      <div className="font-medium text-slate-900">{q.requisition?.requisitionNumber || '—'}</div>
                      <div className="text-xs text-slate-500">{q.requisition?.title}</div>
                    </td>
                    <td className="table-td font-medium text-slate-800">{q.vendor?.name || '—'}</td>
                    <td className="table-td text-xs">
                      {q.deliveryDays} days
                      {q.validUntil && <div className="text-slate-400">Valid till {fmtDate(q.validUntil)}</div>}
                    </td>
                    <td className="table-td text-xs">{q.paymentTerms || '—'}</td>
                    <td className="table-td text-right font-semibold tabular-nums">
                      {fmtMoney(q.total, q.currency || currency)}
                    </td>
                    <td className="table-td">
                      <StatusBadge status={q.status} />
                      {q.selectionJustification && (
                        <p className="mt-1 max-w-[180px] truncate text-[11px] text-slate-500" title={q.selectionJustification}>
                          {q.selectionJustification}
                        </p>
                      )}
                    </td>
                    <td className="table-td text-right">
                      {canManage && q.status === 'submitted' && q.requisition?.status === 'approved' ? (
                        <button
                          type="button"
                          className="btn-success px-3 py-1.5 text-xs"
                          onClick={() => {
                            setSelectModal(q);
                            setJustification('');
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Select Vendor
                        </button>
                      ) : q.status === 'selected' ? (
                        <span className="text-xs font-medium text-emerald-700">Selected by {q.selectedBy?.name || 'team'}</span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Quotation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Vendor Quotation"
        subtitle="Select an approved requisition to pull its line items, then enter supplier pricing."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={submitQuote} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Approved Requisition</label>
              <select
                className="input"
                value={form.requisitionId}
                onChange={(e) => handleReqChange(e.target.value)}
                required
              >
                <option value="">Select requisition...</option>
                {requisitions.filter((r) => r.status === 'approved').map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.requisitionNumber} — {r.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Vendor</label>
              <select
                className="input"
                value={form.vendorId}
                onChange={(e) => setForm((p) => ({ ...p, vendorId: e.target.value }))}
                required
              >
                <option value="">Select vendor...</option>
                {vendors.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Delivery Lead Time (Days)</label>
              <input
                type="number"
                min="0"
                className="input"
                value={form.deliveryDays}
                onChange={(e) => setForm((p) => ({ ...p, deliveryDays: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">Valid Until</label>
              <input
                type="date"
                className="input"
                value={form.validUntil}
                onChange={(e) => setForm((p) => ({ ...p, validUntil: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">Payment Terms</label>
              <input
                className="input"
                value={form.paymentTerms}
                onChange={(e) => setForm((p) => ({ ...p, paymentTerms: e.target.value }))}
                placeholder="Net 30"
              />
            </div>
            <div>
              <label className="label">Notes</label>
              <input
                className="input"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Warranty, shipping, etc."
              />
            </div>
          </div>

          {form.items.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="table-head">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 w-24">Qty</th>
                    <th className="px-3 py-2 w-32">Quoted Price</th>
                    <th className="px-3 py-2 w-24">Tax %</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((item, idx) => {
                    const sub = Number(item.qty || 0) * Number(item.unitPrice || 0);
                    const total = sub + (sub * Number(item.taxRate || 0)) / 100;
                    return (
                      <tr key={idx} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-800">{item.item}</td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            className="input py-1 text-xs"
                            value={item.qty}
                            onChange={(e) => updateLine(idx, 'qty', e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="input py-1 text-xs"
                            value={item.unitPrice}
                            onChange={(e) => updateLine(idx, 'unitPrice', e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="any"
                            className="input py-1 text-xs"
                            value={item.taxRate}
                            onChange={(e) => updateLine(idx, 'taxRate', e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtMoney(total, currency)}</td>
                        <td className="px-3 py-2 text-right">
                          <button type="button" onClick={() => removeLine(idx)} className="text-slate-400 hover:text-rose-600">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="flex justify-end bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900 tabular-nums">
                Quote Total: {fmtMoney(estimatedTotal, currency)}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Quotation'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Select Winning Vendor Modal */}
      <Modal
        open={Boolean(selectModal)}
        onClose={() => setSelectModal(null)}
        title="Select Winning Quotation"
        subtitle={selectModal ? `${selectModal.rfqNumber} · ${selectModal.vendor?.name}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={confirmSelection} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            Total quoted: <span className="font-bold text-slate-900">{fmtMoney(selectModal?.total || 0, selectModal?.currency || currency)}</span>
            <p className="mt-1 text-slate-500">All other submitted quotations for this requisition will be marked rejected.</p>
          </div>
          <div>
            <label className="label">Selection Justification (Required)</label>
            <textarea
              className="input min-h-[90px]"
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="e.g., Lowest total cost with 5-day delivery and 1-year warranty..."
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setSelectModal(null)} disabled={selecting}>
              Cancel
            </button>
            <button type="submit" className="btn-success" disabled={selecting}>
              {selecting ? 'Selecting...' : 'Confirm Selection'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
