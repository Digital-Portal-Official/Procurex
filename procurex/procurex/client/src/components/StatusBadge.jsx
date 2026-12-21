const styles = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
  ordered: 'bg-indigo-100 text-indigo-800',
  open: 'bg-sky-100 text-sky-800',
  partially_received: 'bg-orange-100 text-orange-800',
  received: 'bg-teal-100 text-teal-800',
  matched: 'bg-emerald-100 text-emerald-800',
  mismatch: 'bg-rose-100 text-rose-800',
};

export default function StatusBadge({ status }) {
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize ${
        styles[status] || 'bg-slate-100 text-slate-700'
      }`}
    >
      {String(status).replace('_', ' ')}
    </span>
  );
}
