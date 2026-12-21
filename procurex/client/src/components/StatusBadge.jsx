const STYLES = {
  // Requisition / approval
  draft: 'bg-slate-100 text-slate-700 ring-slate-200',
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  escalated: 'bg-purple-50 text-purple-700 ring-purple-200',
  ordered: 'bg-blue-50 text-blue-700 ring-blue-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  // PO / GRN
  open: 'bg-sky-50 text-sky-700 ring-sky-200',
  sent: 'bg-blue-50 text-blue-700 ring-blue-200',
  partially_received: 'bg-amber-50 text-amber-800 ring-amber-200',
  received: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  closed: 'bg-slate-100 text-slate-700 ring-slate-200',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  discrepancy: 'bg-rose-50 text-rose-700 ring-rose-200',
  // Quotations
  submitted: 'bg-sky-50 text-sky-700 ring-sky-200',
  selected: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  // Invoices / Payments
  matched: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  mismatch: 'bg-rose-50 text-rose-700 ring-rose-200',
  unpaid: 'bg-slate-100 text-slate-700 ring-slate-200',
  on_hold: 'bg-rose-50 text-rose-700 ring-rose-200',
  verified: 'bg-blue-50 text-blue-700 ring-blue-200',
  partially_paid: 'bg-amber-50 text-amber-800 ring-amber-200',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  // Subscription / Vendor / User
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  trial: 'bg-blue-50 text-blue-700 ring-blue-200',
  expired: 'bg-rose-50 text-rose-700 ring-rose-200',
  suspended: 'bg-rose-50 text-rose-700 ring-rose-200',
  inactive: 'bg-slate-100 text-slate-600 ring-slate-200',
  blacklisted: 'bg-rose-100 text-rose-800 ring-rose-300',
  // Priority
  low: 'bg-slate-100 text-slate-600 ring-slate-200',
  medium: 'bg-sky-50 text-sky-700 ring-sky-200',
  high: 'bg-amber-50 text-amber-800 ring-amber-200',
  urgent: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export default function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase();
  const label = String(status || '—').replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${
        STYLES[key] || 'bg-slate-100 text-slate-700 ring-slate-200'
      }`}
    >
      {label}
    </span>
  );
}
