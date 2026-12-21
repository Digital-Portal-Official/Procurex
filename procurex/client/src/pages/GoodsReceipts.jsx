import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PackageCheck, Plus, AlertTriangle, Eye } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, hasRole } from '../utils';

export default function GoodsReceipts() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const canCreate = hasRole(user, ['storekeeper', 'finance_manager', 'company_admin']);

  const [grns, setGrns] = useState([]);
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [lines, setLines] = useState([]);
  const [saving, setSaving] = useState(false);

  const [viewGrn, setViewGrn] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [gRes, pRes] = await Promise.all([api.get(`/grns${qs}`), api.get('/purchase-orders')]);
      setGrns(gRes.data || []);
      setPos((pRes.data || []).filter((p) => ['open', 'sent', 'partially_received'].includes(p.status)));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load goods receipts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  useEffect(() => {
    const poId = searchParams.get('poId');
    if (poId && canCreate && pos.length > 0) {
      setCreateOpen(true);
      pickPO(poId);
    }
  }, [searchParams, pos.length]);

  const pickPO = async (poId) => {
    setSelectedPoId(poId);
    if (!poId) {
      setLines([]);
      return;
    }
    try {
      const { data } = await api.get(`/purchase-orders/${poId}`);
      const po = data.po;
      const priorByKey = new Map();
      for (const g of data.grns || []) {
        for (const it of g.items || []) {
          const key = it.lineId || String(it.item).trim().toLowerCase();
          priorByKey.set(key, (priorByKey.get(key) || 0) + Number(it.acceptedQty ?? it.qty ?? 0));
        }
      }
      setLines(
        (po.items || []).map((it) => {
          const key = it.lineId || String(it.item).trim().toLowerCase();
          const already = priorByKey.get(key) || 0;
          const remaining = Math.max(0, Number(it.qty) - already);
          return {
            lineId: it.lineId,
            item: it.item,
            unit: it.unit || 'pcs',
            orderedQty: it.qty,
            remainingQty: remaining,
            receivedQty: remaining,
            damagedQty: 0,
            missingQty: 0,
            conditionNotes: '',
          };
        })
      );
    } catch {
      toast.error('Could not load PO line items');
    }
  };

  const updateLine = (idx, field, value) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: value } : l)));
  };

  const submitGRN = async (e) => {
    e.preventDefault();
    if (!selectedPoId) return;
    setSaving(true);
    try {
      const payload = {
        poId: selectedPoId,
        receivedDate,
        note,
        inspectionNotes,
        items: lines.map((l) => ({
          lineId: l.lineId,
          item: l.item,
          receivedQty: Number(l.receivedQty || 0),
          damagedQty: Number(l.damagedQty || 0),
          missingQty: Number(l.missingQty || 0),
          conditionNotes: l.conditionNotes,
        })),
      };
      const { data } = await api.post('/grns', payload);
      toast.success(
        data.hasDiscrepancy
          ? `${data.grnNumber} recorded with discrepancy alert`
          : `${data.grnNumber} recorded cleanly`
      );
      setCreateOpen(false);
      setSelectedPoId('');
      setLines([]);
      setNote('');
      setInspectionNotes('');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record GRN');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Receiving"
        title="Goods Receipt Notes (GRN)"
        subtitle="Inspect incoming vendor deliveries, count actual quantities, and flag damaged or missing items."
        actions={
          canCreate && (
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Record Goods Receipt
            </button>
          )
        }
      />

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</label>
          <select className="input w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Receipts</option>
            <option value="completed">Completed</option>
            <option value="discrepancy">With Discrepancy</option>
          </select>
        </div>
        <span className="text-xs text-slate-500">{grns.length} receipt(s)</span>
      </div>

      {loading ? (
        <LoadingState label="Loading goods receipts..." />
      ) : grns.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={PackageCheck}
            title="No goods receipts recorded"
            description="Once purchase orders are delivered, record actual received counts here."
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">GRN #</th>
                  <th className="table-th">PO #</th>
                  <th className="table-th">Vendor</th>
                  <th className="table-th">Received Date</th>
                  <th className="table-th">Received By</th>
                  <th className="table-th">Items</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {grns.map((g) => (
                  <tr key={g._id} className="table-row">
                    <td className="table-td font-mono text-xs font-semibold text-blue-700">{g.grnNumber}</td>
                    <td className="table-td">
                      {g.po?._id ? (
                        <Link to={`/purchase-orders/${g.po._id}`} className="font-mono text-xs text-slate-800 hover:text-blue-700 hover:underline">
                          {g.po.poNumber}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="table-td font-medium text-slate-800">{g.vendor?.name || '—'}</td>
                    <td className="table-td text-xs text-slate-500">{fmtDate(g.receivedDate || g.createdAt)}</td>
                    <td className="table-td text-xs">{g.receivedBy?.name || '—'}</td>
                    <td className="table-td text-xs">{(g.items || []).length} line(s)</td>
                    <td className="table-td">
                      <StatusBadge status={g.status} />
                    </td>
                    <td className="table-td text-right">
                      <button type="button" className="btn-ghost text-xs" onClick={() => setViewGrn(g)}>
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record GRN Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Goods Receipt Note"
        subtitle="Accepted quantity is calculated automatically as (Received - Damaged)."
        maxWidth="max-w-4xl"
      >
        <form onSubmit={submitGRN} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Purchase Order</label>
              <select className="input" value={selectedPoId} onChange={(e) => pickPO(e.target.value)} required>
                <option value="">Select open purchase order...</option>
                {pos.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.poNumber} — {p.vendor?.name} ({p.status.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Received Date</label>
              <input
                type="date"
                className="input"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                required
              />
            </div>
          </div>

          {lines.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="table-head">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 text-right">Remaining</th>
                    <th className="px-3 py-2 w-24">Received</th>
                    <th className="px-3 py-2 w-24">Damaged</th>
                    <th className="px-3 py-2 w-24">Missing</th>
                    <th className="px-3 py-2 text-right">Accepted</th>
                    <th className="px-3 py-2 w-40">Condition Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, idx) => {
                    const accepted = Math.max(0, Number(l.receivedQty || 0) - Number(l.damagedQty || 0));
                    const bad = Number(l.damagedQty || 0) > 0 || Number(l.missingQty || 0) > 0;
                    return (
                      <tr key={idx} className={`border-t border-slate-100 ${bad ? 'bg-rose-50/40' : ''}`}>
                        <td className="px-3 py-2 font-medium text-slate-900">{l.item}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                          {l.remainingQty} {l.unit}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="input py-1 text-xs"
                            value={l.receivedQty}
                            onChange={(e) => updateLine(idx, 'receivedQty', e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="input py-1 text-xs"
                            value={l.damagedQty}
                            onChange={(e) => updateLine(idx, 'damagedQty', e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="input py-1 text-xs"
                            value={l.missingQty}
                            onChange={(e) => updateLine(idx, 'missingQty', e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-emerald-700">{accepted}</td>
                        <td className="px-3 py-2">
                          <input
                            className="input py-1 text-xs"
                            value={l.conditionNotes}
                            onChange={(e) => updateLine(idx, 'conditionNotes', e.target.value)}
                            placeholder="Optional note"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Delivery Note / Challan Ref</label>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="DC-1029 / Driver info" />
            </div>
            <div>
              <label className="label">Inspection Notes</label>
              <input
                className="input"
                value={inspectionNotes}
                onChange={(e) => setInspectionNotes(e.target.value)}
                placeholder="Packaging condition, batch verification..."
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving || !selectedPoId}>
              {saving ? 'Recording...' : 'Save Goods Receipt'}
            </button>
          </div>
        </form>
      </Modal>

      {/* GRN Detail Modal */}
      <Modal
        open={Boolean(viewGrn)}
        onClose={() => setViewGrn(null)}
        title={viewGrn?.grnNumber || 'Goods Receipt'}
        subtitle={viewGrn ? `PO: ${viewGrn.po?.poNumber || '—'} · Vendor: ${viewGrn.vendor?.name || '—'}` : ''}
        maxWidth="max-w-2xl"
      >
        {viewGrn && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={viewGrn.status} />
              <span className="text-xs text-slate-500">
                Received {fmtDate(viewGrn.receivedDate || viewGrn.createdAt)} by {viewGrn.receivedBy?.name || '—'}
              </span>
            </div>
            {viewGrn.hasDiscrepancy && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Damaged or missing items were recorded. Procurement and Finance have been notified.</span>
              </div>
            )}
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="table-head">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 text-right">Received</th>
                    <th className="px-3 py-2 text-right">Damaged</th>
                    <th className="px-3 py-2 text-right">Missing</th>
                    <th className="px-3 py-2 text-right">Accepted</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewGrn.items || []).map((it, idx) => (
                    <tr key={idx} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-900">{it.item}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{it.receivedQty ?? it.qty}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-rose-600">{it.damagedQty || 0}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-amber-700">{it.missingQty || 0}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
                        {it.acceptedQty ?? it.qty}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{it.conditionNotes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(viewGrn.note || viewGrn.inspectionNotes) && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                {viewGrn.note && <p><span className="font-semibold text-slate-800">Note:</span> {viewGrn.note}</p>}
                {viewGrn.inspectionNotes && (
                  <p><span className="font-semibold text-slate-800">Inspection:</span> {viewGrn.inspectionNotes}</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
