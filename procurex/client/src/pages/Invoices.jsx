import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Receipt,
  Plus,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Eye,
  Trash2,
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtMoney, hasRole } from '../utils';

export default function Invoices() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const currency = user?.company?.currency || 'PKR';
  const canWrite = hasRole(user, ['finance_manager', 'company_admin']);

  const [invoices, setInvoices] = useState([]);
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [matchFilter, setMatchFilter] = useState('');
  const [payFilter, setPayFilter] = useState('');

  // Create invoice modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    poId: '',
    invoiceNumber: '',
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    notes: '',
    items: [],
  });
  const [saving, setSaving] = useState(false);

  // Detail modal
  const [detail, setDetail] = useState(null);
  const [resolveNote, setResolveNote] = useState('');
  const [payForm, setPayForm] = useState({ amount: '', method: 'bank_transfer', referenceNumber: '', notes: '' });
  const [actionBusy, setActionBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (matchFilter) qs.set('status', matchFilter);
      if (payFilter) qs.set('paymentStatus', payFilter);
      const [iRes, pRes] = await Promise.all([
        api.get(`/invoices?${qs.toString()}`),
        api.get('/purchase-orders'),
      ]);
      setInvoices(iRes.data || []);
      setPos((pRes.data || []).filter((p) => p.status !== 'cancelled'));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [matchFilter, payFilter]);

  useEffect(() => {
    const poId = searchParams.get('poId');
    if (poId && canWrite && pos.length > 0) {
      setCreateOpen(true);
      pickPO(poId);
    }
  }, [searchParams, pos.length]);

  const pickPO = async (poId) => {
    if (!poId) {
      setForm((p) => ({ ...p, poId: '', items: [] }));
      return;
    }
    try {
      const { data } = await api.get(`/purchase-orders/${poId}`);
      setForm((p) => ({
        ...p,
        poId,
        items: (data.po.items || []).map((i) => ({
          lineId: i.lineId,
          product: i.product,
          item: i.item,
          qty: i.qty,
          unitPrice: i.unitPrice,
          taxRate: i.taxRate || 0,
        })),
      }));
    } catch {
      toast.error('Failed to load PO items');
    }
  };

  const updateLine = (idx, field, val) => {
    setForm((p) => ({ ...p, items: p.items.map((l, i) => (i === idx ? { ...l, [field]: val } : l)) }));
  };

  const removeLine = (idx) => {
    setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }));
  };

  const invTotal = useMemo(() => {
    return form.items.reduce((sum, i) => {
      const sub = Number(i.qty || 0) * Number(i.unitPrice || 0);
      return sum + sub + (sub * Number(i.taxRate || 0)) / 100;
    }, 0);
  }, [form.items]);

  const createInvoice = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/invoices', {
        ...form,
        items: form.items.map((i) => ({
          ...i,
          qty: Number(i.qty),
          unitPrice: Number(i.unitPrice),
          taxRate: Number(i.taxRate || 0),
        })),
      });
      toast.success(
        data.status === 'matched'
          ? `Invoice ${data.invoiceNumber} passed 3-Way Match!`
          : `Invoice ${data.invoiceNumber} flagged with ${data.issues?.length || 1} mismatch(es) — payment held.`
      );
      setCreateOpen(false);
      setForm({
        poId: '',
        invoiceNumber: '',
        invoiceDate: new Date().toISOString().slice(0, 10),
        dueDate: '',
        notes: '',
        items: [],
      });
      await load();
      openDetail(data._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to enter invoice');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id) => {
    try {
      const { data } = await api.get(`/invoices/${id}`);
      setDetail(data);
      setResolveNote('');
      const rem = Math.max(0, Number(data.invoice.total) - Number(data.invoice.paidAmount || 0));
      setPayForm({ amount: rem ? String(Math.round(rem * 100) / 100) : '', method: 'bank_transfer', referenceNumber: '', notes: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load invoice details');
    }
  };

  const resolveDiscrepancy = async (e) => {
    e.preventDefault();
    if (!detail?.invoice || !resolveNote.trim()) return;
    setActionBusy(true);
    try {
      await api.post(`/invoices/${detail.invoice._id}/resolve`, { note: resolveNote.trim() });
      toast.success('Discrepancy resolved');
      await openDetail(detail.invoice._id);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to resolve discrepancy');
    } finally {
      setActionBusy(false);
    }
  };

  const verifyInvoice = async () => {
    if (!detail?.invoice) return;
    setActionBusy(true);
    try {
      await api.post(`/invoices/${detail.invoice._id}/verify`);
      toast.success('Invoice verified and ready for payment');
      await openDetail(detail.invoice._id);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to verify invoice');
    } finally {
      setActionBusy(false);
    }
  };

  const recordPayment = async (e) => {
    e.preventDefault();
    if (!detail?.invoice) return;
    setActionBusy(true);
    try {
      await api.post(`/invoices/${detail.invoice._id}/payments`, {
        amount: Number(payForm.amount),
        method: payForm.method,
        referenceNumber: payForm.referenceNumber,
        notes: payForm.notes,
      });
      toast.success('Vendor payment recorded');
      await openDetail(detail.invoice._id);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance & Matching"
        title="Invoices & 3-Way Match"
        subtitle="Automatically verify vendor bills against Purchase Orders and Goods Receipts before releasing payment."
        actions={
          canWrite && (
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Enter Vendor Invoice
            </button>
          )
        }
      />

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <select className="input w-44" value={matchFilter} onChange={(e) => setMatchFilter(e.target.value)}>
          <option value="">All Match Results</option>
          <option value="matched">Matched</option>
          <option value="mismatch">Mismatch</option>
        </select>
        <select className="input w-44" value={payFilter} onChange={(e) => setPayFilter(e.target.value)}>
          <option value="">All Payment Statuses</option>
          <option value="on_hold">On Hold</option>
          <option value="unpaid">Unpaid</option>
          <option value="verified">Verified</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
        </select>
        <span className="ml-auto text-xs text-slate-500">{invoices.length} invoice(s)</span>
      </div>

      {loading ? (
        <LoadingState label="Loading invoices..." />
      ) : invoices.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Receipt}
            title="No invoices entered"
            description="Record vendor invoices to run automated 3-way matching against POs and GRNs."
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Invoice #</th>
                  <th className="table-th">PO #</th>
                  <th className="table-th">Vendor</th>
                  <th className="table-th">Date</th>
                  <th className="table-th text-right">Total</th>
                  <th className="table-th text-right">Paid</th>
                  <th className="table-th">3-Way Match</th>
                  <th className="table-th">Payment</th>
                  <th className="table-th text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv._id} className="table-row">
                    <td className="table-td font-mono text-xs font-semibold text-blue-700">{inv.invoiceNumber}</td>
                    <td className="table-td font-mono text-xs">{inv.po?.poNumber || '—'}</td>
                    <td className="table-td font-medium text-slate-800">{inv.vendor?.name || '—'}</td>
                    <td className="table-td text-xs text-slate-500">{fmtDate(inv.invoiceDate)}</td>
                    <td className="table-td text-right font-semibold tabular-nums">{fmtMoney(inv.total, inv.currency || currency)}</td>
                    <td className="table-td text-right text-xs tabular-nums text-emerald-700">
                      {fmtMoney(inv.paidAmount || 0, inv.currency || currency)}
                    </td>
                    <td className="table-td"><StatusBadge status={inv.status} /></td>
                    <td className="table-td"><StatusBadge status={inv.paymentStatus} /></td>
                    <td className="table-td text-right">
                      <button type="button" className="btn-ghost text-xs text-blue-700" onClick={() => openDetail(inv._id)}>
                        <Eye className="h-3.5 w-3.5" />
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Enter Vendor Invoice"
        subtitle="Lines are matched against PO quantities, unit prices, and accepted GRN counts."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={createInvoice} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Purchase Order</label>
              <select className="input" value={form.poId} onChange={(e) => pickPO(e.target.value)} required>
                <option value="">Select PO...</option>
                {pos.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.poNumber} — {p.vendor?.name} ({fmtMoney(p.total, currency)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Vendor Invoice #</label>
              <input
                className="input"
                value={form.invoiceNumber}
                onChange={(e) => setForm((p) => ({ ...p, invoiceNumber: e.target.value }))}
                placeholder="INV-2026-001"
                required
              />
            </div>
            <div>
              <label className="label">Invoice Date</label>
              <input
                type="date"
                className="input"
                value={form.invoiceDate}
                onChange={(e) => setForm((p) => ({ ...p, invoiceDate: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">Due Date</label>
              <input
                type="date"
                className="input"
                value={form.dueDate}
                onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
              />
            </div>
          </div>

          {form.items.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="table-head">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 w-24">Billed Qty</th>
                    <th className="px-3 py-2 w-32">Unit Price</th>
                    <th className="px-3 py-2 w-24">Tax %</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                    <th className="px-3 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((l, idx) => {
                    const sub = Number(l.qty || 0) * Number(l.unitPrice || 0);
                    const total = sub + (sub * Number(l.taxRate || 0)) / 100;
                    return (
                      <tr key={idx} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-900">{l.item}</td>
                        <td className="px-3 py-2">
                          <input type="number" min="0" step="any" className="input py-1 text-xs" value={l.qty} onChange={(e) => updateLine(idx, 'qty', e.target.value)} />
                        </td>
                        <td className="px-3 py-2">
                          <input type="number" min="0" step="any" className="input py-1 text-xs" value={l.unitPrice} onChange={(e) => updateLine(idx, 'unitPrice', e.target.value)} />
                        </td>
                        <td className="px-3 py-2">
                          <input type="number" min="0" max="100" step="any" className="input py-1 text-xs" value={l.taxRate} onChange={(e) => updateLine(idx, 'taxRate', e.target.value)} />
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
                Invoice Total: {fmtMoney(invTotal, currency)}
              </div>
            </div>
          )}

          <div>
            <label className="label">Notes</label>
            <input className="input" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Optional remarks" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving || !form.poId}>
              {saving ? 'Running 3-Way Match...' : 'Submit & Run 3-Way Match'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Invoice Detail / Match Review / Verify / Payment Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Invoice ${detail.invoice.invoiceNumber}` : 'Invoice'}
        subtitle={detail ? `${detail.invoice.vendor?.name || ''} · PO ${detail.invoice.po?.poNumber || ''}` : ''}
        maxWidth="max-w-3xl"
      >
        {detail && (() => {
          const { invoice, payments = [] } = detail;
          const remaining = Math.max(0, Number(invoice.total) - Number(invoice.paidAmount || 0));
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={invoice.status} />
                  <StatusBadge status={invoice.paymentStatus} />
                </div>
                <div className="text-right text-sm">
                  <div className="font-bold text-slate-900 tabular-nums">
                    Total: {fmtMoney(invoice.total, invoice.currency || currency)}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    Paid: {fmtMoney(invoice.paidAmount || 0, invoice.currency || currency)} · Remaining:{' '}
                    {fmtMoney(remaining, invoice.currency || currency)}
                  </div>
                </div>
              </div>

              {/* Mismatch issues */}
              {invoice.status === 'mismatch' && (invoice.issues || []).length > 0 && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
                    <AlertTriangle className="h-4 w-4" />
                    3-Way Match Discrepancies Found
                  </div>
                  <ul className="list-disc pl-5 text-xs text-rose-800 space-y-1">
                    {invoice.issues.map((iss, idx) => (
                      <li key={idx}>{typeof iss === 'string' ? iss : iss.message || JSON.stringify(iss)}</li>
                    ))}
                  </ul>
                  {invoice.discrepancyResolution?.resolved && (
                    <div className="mt-2 rounded bg-white/80 px-3 py-2 text-xs text-emerald-800 border border-emerald-200">
                      Resolved by {invoice.discrepancyResolution.resolvedBy?.name || 'Finance'}:{' '}
                      {invoice.discrepancyResolution.note}
                    </div>
                  )}
                </div>
              )}

              {/* Resolve discrepancy form */}
              {canWrite && invoice.status === 'mismatch' && !invoice.discrepancyResolution?.resolved && (
                <form onSubmit={resolveDiscrepancy} className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                  <label className="label text-amber-900">Resolve Discrepancy (Vendor Credit Note / Agreement)</label>
                  <textarea
                    className="input bg-white min-h-[70px]"
                    value={resolveNote}
                    onChange={(e) => setResolveNote(e.target.value)}
                    placeholder="Document credit note # or vendor confirmation..."
                    required
                  />
                  <div className="flex justify-end">
                    <button type="submit" className="btn-navy text-xs" disabled={actionBusy}>
                      Mark Discrepancy Resolved
                    </button>
                  </div>
                </form>
              )}

              {/* Verify button */}
              {canWrite &&
                ['unpaid'].includes(invoice.paymentStatus) &&
                (invoice.status === 'matched' || invoice.discrepancyResolution?.resolved) && (
                  <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-4">
                    <div className="text-xs text-blue-900">
                      <div className="font-semibold">Ready for financial verification</div>
                      <p>Verify this invoice to unlock manual payment recording.</p>
                    </div>
                    <button type="button" className="btn-primary text-xs" onClick={verifyInvoice} disabled={actionBusy}>
                      <CheckCircle2 className="h-4 w-4" />
                      Verify Invoice
                    </button>
                  </div>
                )}

              {/* Record payment */}
              {canWrite && ['verified', 'partially_paid'].includes(invoice.paymentStatus) && remaining > 0 && (
                <form onSubmit={recordPayment} className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CreditCard className="h-4 w-4" />
                    Record Vendor Payment
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="label">Amount</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        max={remaining}
                        className="input bg-white"
                        value={payForm.amount}
                        onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
                        required
                      />
                    </div>
                    <div>
                      <label className="label">Method</label>
                      <select
                        className="input bg-white"
                        value={payForm.method}
                        onChange={(e) => setPayForm((p) => ({ ...p, method: e.target.value }))}
                      >
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="cheque">Cheque</option>
                        <option value="cash">Cash</option>
                        <option value="online">Online</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="label">Reference #</label>
                      <input
                        className="input bg-white"
                        value={payForm.referenceNumber}
                        onChange={(e) => setPayForm((p) => ({ ...p, referenceNumber: e.target.value }))}
                        placeholder="TXN / Cheque #"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" className="btn-success text-xs" disabled={actionBusy}>
                      Record Payment
                    </button>
                  </div>
                </form>
              )}

              {/* Payment History */}
              {payments.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Payment History</h3>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="table-head">
                        <tr>
                          <th className="px-3 py-2">Payment #</th>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Method</th>
                          <th className="px-3 py-2">Ref #</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payments.map((p) => (
                          <tr key={p._id} className="border-t border-slate-100">
                            <td className="px-3 py-2 font-mono font-semibold text-blue-700">{p.paymentNumber}</td>
                            <td className="px-3 py-2">{fmtDate(p.paymentDate || p.createdAt)}</td>
                            <td className="px-3 py-2 capitalize">{String(p.method || '').replace(/_/g, ' ')}</td>
                            <td className="px-3 py-2">{p.referenceNumber || '—'}</td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
                              {fmtMoney(p.amount, p.currency || currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
