import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../api';
import { fmt } from '../utils';

export default function Reports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/reports/summary')
      .then((r) => setData(r.data))
      .catch((err) => setError(err.response?.data?.message || 'Could not load reports'));
  }, []);

  if (error) return <div className="rounded-lg bg-rose-50 px-4 py-3 text-rose-700">{error}</div>;
  if (!data) return <div className="text-slate-400">Loading...</div>;

  const stats = [
    { label: 'Total spend', value: fmt(data.totalSpend) },
    { label: 'Purchase orders', value: data.poCount },
    { label: 'Pending requisitions', value: data.pendingRequisitions },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Spend Reports</h1>
        <p className="text-sm text-slate-500">Live numbers from purchase orders and invoices</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="card p-6">
            <div className="text-sm text-slate-500">{s.label}</div>
            <div className="mt-2 text-3xl font-bold">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="card p-6">
        <h2 className="mb-4 font-semibold">Spend by vendor</h2>
        {data.byVendor.length === 0 ? (
          <p className="text-sm text-slate-400">No purchase orders yet</p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byVendor}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="vendor" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => fmt(v)} />
                <Bar dataKey="spend" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="card p-6">
        <h2 className="mb-4 font-semibold">Invoice match results</h2>
        <div className="flex gap-6">
          {data.invoiceStats.length === 0 && <p className="text-sm text-slate-400">No invoices yet</p>}
          {data.invoiceStats.map((s) => (
            <div key={s.status}>
              <div className="text-sm capitalize text-slate-500">{s.status}</div>
              <div className="text-2xl font-bold">{s.count}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
