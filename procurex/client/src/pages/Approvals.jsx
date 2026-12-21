import { useEffect, useState } from 'react';
import {
  CheckSquare,
  CheckCircle2,
  XCircle,
  ArrowUpCircle,
  History,
  Clock,
  ChevronRight,
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtDateTime, fmtMoney, roleLabel } from '../utils';

export default function Approvals() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';

  const [tab, setTab] = useState('queue');
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState('approve');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [qRes, hRes] = await Promise.all([
        api.get('/requisitions/queue'),
        api.get('/requisitions/history'),
      ]);
      setQueue(qRes.data || []);
      setHistory(hRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openDecision = (reqDoc, action) => {
    setSelected(reqDoc);
    setDecision(action);
    setComment('');
  };

  const submitDecision = async (e) => {
    e.preventDefault();
    if (!selected) return;
    if (decision === 'reject' && !comment.trim()) {
      toast.error('Please explain the reason for rejection.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/requisitions/${selected._id}/decision`, {
        decision,
        comment: comment.trim(),
      });
      toast.success(
        decision === 'approve'
          ? 'Requisition approved'
          : decision === 'reject'
            ? 'Requisition rejected'
            : 'Requisition escalated for senior review'
      );
      setSelected(null);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit decision');
    } finally {
      setSubmitting(false);
    }
  };

  const itemsToShow = tab === 'queue' ? queue : history;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Governance"
        title="Approval Queue"
        subtitle="Review pending purchase requisitions, check approval chains, and record decisions."
        actions={
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'queue' ? 'bg-[#0f1f3d] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Pending ({queue.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'history' ? 'bg-[#0f1f3d] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              History ({history.length})
            </button>
          </div>
        }
      />

      {loading ? (
        <LoadingState label="Loading approval queue..." />
      ) : itemsToShow.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={tab === 'queue' ? CheckSquare : History}
            title={tab === 'queue' ? 'No pending approvals' : 'No approval history yet'}
            description={
              tab === 'queue'
                ? 'You are all caught up. Requisitions assigned to your role will appear here.'
                : 'Decisions you take will appear in this log for traceability.'
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {itemsToShow.map((r) => {
            const currentStep = (r.approvals || []).find((a) => a.level === r.currentLevel);
            return (
              <div key={r._id} className="card-padded space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700">
                        {r.requisitionNumber || 'PR'}
                      </span>
                      <StatusBadge status={r.status} />
                      <StatusBadge status={r.priority || 'medium'} />
                      {tab === 'queue' && currentStep && (
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-inset ring-blue-200">
                          Level {currentStep.level} · {currentStep.label || roleLabel(currentStep.role)}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900">{r.title}</h2>
                    <p className="text-xs text-slate-500">
                      Requested by <span className="font-medium text-slate-700">{r.requester?.name || '—'}</span>
                      {r.department ? ` · ${r.department}` : ''}
                      {` · ${fmtDate(r.createdAt)}`}
                      {r.requiredDate ? ` · Needed by ${fmtDate(r.requiredDate)}` : ''}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Estimated Total</p>
                    <p className="text-xl font-bold text-slate-900 tabular-nums">
                      {fmtMoney(r.total, r.currency || currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {(r.items || []).length} line item{(r.items || []).length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>

                {r.justification && (
                  <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Justification: </span>
                    {r.justification}
                  </div>
                )}

                {/* Line items preview */}
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="table-head">
                      <tr>
                        <th className="px-3 py-2">Item</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Unit Price</th>
                        <th className="px-3 py-2 text-right">Tax %</th>
                        <th className="px-3 py-2 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(r.items || []).map((item, idx) => {
                        const base = Number(item.qty) * Number(item.unitPrice);
                        const withTax = base + (base * Number(item.taxRate || 0)) / 100;
                        return (
                          <tr key={item.lineId || idx} className="border-t border-slate-100">
                            <td className="px-3 py-2 font-medium text-slate-800">{item.item}</td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {item.qty} {item.unit || ''}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {fmtMoney(item.unitPrice, r.currency || currency)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{item.taxRate || 0}%</td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">
                              {fmtMoney(withTax, r.currency || currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Approval chain visual */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(r.approvals || []).map((step, idx) => (
                    <div key={step.level} className="flex items-center gap-2">
                      <div
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                          step.status === 'approved'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : step.status === 'rejected'
                              ? 'border-rose-200 bg-rose-50 text-rose-800'
                              : step.status === 'escalated'
                                ? 'border-purple-200 bg-purple-50 text-purple-800'
                                : step.level === r.currentLevel && r.status === 'pending'
                                  ? 'border-blue-300 bg-blue-50 text-blue-800 ring-1 ring-blue-200'
                                  : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        <div className="font-semibold">
                          L{step.level}: {step.label || roleLabel(step.role)}
                        </div>
                        <div className="mt-0.5 capitalize opacity-80">
                          {step.approverName ? `${step.approverName} · ` : ''}
                          {step.status}
                        </div>
                      </div>
                      {idx < r.approvals.length - 1 && <ChevronRight className="h-3.5 w-3.5 text-slate-300" />}
                    </div>
                  ))}
                </div>

                {tab === 'queue' ? (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      className="btn-secondary text-purple-700 hover:bg-purple-50"
                      onClick={() => openDecision(r, 'escalate')}
                    >
                      <ArrowUpCircle className="h-4 w-4" />
                      Escalate
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => openDecision(r, 'reject')}
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </button>
                    <button
                      type="button"
                      className="btn-success"
                      onClick={() => openDecision(r, 'approve')}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve
                    </button>
                  </div>
                ) : (
                  (r.approvalHistory || []).length > 0 && (
                    <div className="border-t border-slate-100 pt-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Decision Timeline
                      </p>
                      <div className="space-y-1.5">
                        {r.approvalHistory.slice(-5).map((h, idx) => (
                          <div key={idx} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                            <StatusBadge status={h.action} />
                            <span className="font-medium text-slate-800">{h.actorName}</span>
                            <span className="text-slate-400">({roleLabel(h.role)})</span>
                            {h.comment && <span className="italic text-slate-500">— "{h.comment}"</span>}
                            <span className="ml-auto text-[11px] text-slate-400">{fmtDateTime(h.at)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          decision === 'approve'
            ? 'Approve Requisition'
            : decision === 'reject'
              ? 'Reject Requisition'
              : 'Escalate Requisition'
        }
        subtitle={selected ? `${selected.requisitionNumber || 'PR'} — ${selected.title}` : ''}
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitDecision} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            Total value:{' '}
            <span className="font-semibold text-slate-900">
              {fmtMoney(selected?.total || 0, selected?.currency || currency)}
            </span>
            {decision === 'escalate' && (
              <p className="mt-1 text-purple-700">
                Escalating adds a senior Company Admin approval step and notifies administrators.
              </p>
            )}
          </div>

          <div>
            <label className="label">
              {decision === 'reject' ? 'Rejection Reason (Required)' : 'Comment (Optional)'}
            </label>
            <textarea
              className="input min-h-[100px]"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                decision === 'reject'
                  ? 'Explain why this request is rejected so the requester can revise it...'
                  : 'Add an optional note for the audit trail...'
              }
              required={decision === 'reject'}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setSelected(null)} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={
                decision === 'reject'
                  ? 'btn-danger'
                  : decision === 'escalate'
                    ? 'btn-navy'
                    : 'btn-success'
              }
            >
              {submitting
                ? 'Saving...'
                : decision === 'approve'
                  ? 'Confirm Approval'
                  : decision === 'reject'
                    ? 'Confirm Rejection'
                    : 'Confirm Escalation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
