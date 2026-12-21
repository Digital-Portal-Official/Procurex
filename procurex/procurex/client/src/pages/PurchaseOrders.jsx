import { useEffect, useState } from 'react';
import api from '../api';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { fmt, fmtDate } from '../utils';

export default function PurchaseOrders() {
  const { user } = useAuth();
  const isFinance = user.role === 'finance';

  const [pos, setPos] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [approved, setApproved] = useState([]);
  const [newPo, setNewPo] = useState({ requisitionId: '', vendorId: '' });
  const [detail, setDetail] = useState(null); // { po, grns, invoices }
  const [grnQty, setGrnQty] = useState({});
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceLines, setInvoiceLines] = useState([]);
  const [message, setMessage] = useState('');

  const loadAll = () => {
    api.get('/purchase-orders').then((r) => setPos(r.data));
    if (isFinance) {
      api.get('/vendors').then((r) => setVendors(r.data));
      api.get('/requisitions').then((r) => setApproved(r.data.filter((x) => x.status === 'approved')));
    }
  };

  const openDetail = async (id) => {
    const { data } = await api.get(`/purchase-orders/${id}`);
    setDetail(data);
    setGrnQty({});
    setInvoiceNo('');
    setInvoiceLines(data.po.items.map((i) => ({ item: i.item, qty: i.qty, unitPrice: i.unitPrice })));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const createPo = async (e) => {
    e.preventDefault();
    setMessage('');
    try {
      const { data } = await api.post('/purchase-orders', newPo);
      setNewPo({ requisitionId: '', vendorId: '' });
      loadAll();
      openDetail(data._id);
      setMessage(`${data.poNumber} created`);
    } catch (err) {
      setMessage(err.response?.data?.message || 'Could not create PO');
    }
  };

  const recordGrn = async () => {
    setMessage('');
    const items = detail.po.items
      .map((i) => ({ item: i.item, qty: Number(grnQty[i.item] || 0) }))
      .filter((i) => i.qty > 0);
    if (items.length === 0) return setMessage('Enter received quantities');
    try {
      await api.post('/grns', { poId: detail.po._id, items });
      setMessage('Goods receipt recorded');
      openDetail(detail.po._id);
      loadAll();
    } catch (err) {
      setMessage(err.response?.data?.message || 'GRN failed');
    }
  };

  const submitInvoice = async (e) => {
    e.preventDefault();
    setMessage('');
    try {
      const { data } = await api.post('/invoices', {
        poId: detail.po._id,
        invoiceNumber: invoiceNo,
        items: invoiceLines,
      });
      setMessage(data.status === 'matched' ? 'Invoice matched' : 'Invoice saved with mismatches');
      openDetail(detail.po._id);
    } catch (err) {
      setMessage(err.response?.data?.message || 'Invoice failed');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Purchase Orders</h1>
        <p className="text-sm text-slate-500">PO, goods receipt and invoice matching</p>
      </div>

      {message && <div className="rounded-lg bg-indigo-50 px-4 py-2 text-sm text-indigo-800">{message}</div>}

      {isFinance && (
        <form onSubmit={createPo} className="card grid gap-4 p-6 md:grid-cols-[1fr_1fr_auto]">
          <select className="input" value={newPo.requisitionId} onChange={(e) => setNewPo({ ...newPo, requisitionId: e.target.value })} required>
            <option value="">Select approved requisition</option>
            {approved.map((r) => (
              <option key={r._id} value={r._id}>
                {r.title} ({fmt(r.total)})
              </option>
            ))}
          </select>
          <select className="input" value={newPo.vendorId} onChange={(e) => setNewPo({ ...newPo, vendorId: e.target.value })} required>
            <option value="">Select vendor</option>
            {vendors.map((v) => (
              <option key={v._id} value={v._id}>{v.name}</option>
            ))}
          </select>
          <button className="btn-primary" disabled={!newPo.requisitionId || !newPo.vendorId}>Create PO</button>
        </form>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3">PO #</th>
              <th className="px-6 py-3">Vendor</th>
              <th className="px-6 py-3">Requisition</th>
              <th className="px-6 py-3">Date</th>
              <th className="px-6 py-3">Total</th>
              <th className="px-6 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {pos.length === 0 && (
              <tr><td colSpan={6} className="px-6 py-10 text-center text-slate-400">No purchase orders yet</td></tr>
            )}
            {pos.map((p) => (
              <tr key={p._id} onClick={() => openDetail(p._id)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                <td className="px-6 py-4 font-medium text-indigo-700">{p.poNumber}</td>
                <td className="px-6 py-4">{p.vendor?.name}</td>
                <td className="px-6 py-4">{p.requisition?.title}</td>
                <td className="px-6 py-4">{fmtDate(p.createdAt)}</td>
                <td className="px-6 py-4">{fmt(p.total)}</td>
                <td className="px-6 py-4"><StatusBadge status={p.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="card space-y-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold">{detail.po.poNumber}</h2>
              <p className="text-sm text-slate-500">
                {detail.po.vendor?.name} · {detail.po.requisition?.title}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={detail.po.status} />
              <span className="text-lg font-bold">{fmt(detail.po.total)}</span>
            </div>
          </div>

          <div>
            <h3 className="mb-2 font-semibold">Ordered items</h3>
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Item</th>
                  <th className="py-2">Ordered</th>
                  <th className="py-2">Received</th>
                  <th className="py-2">Unit price</th>
                </tr>
              </thead>
              <tbody>
                {detail.po.items.map((i) => {
                  const received = detail.grns.reduce(
                    (s, g) => s + (g.items.find((x) => x.item === i.item)?.qty || 0),
                    0
                  );
                  return (
                    <tr key={i.item} className="border-t border-slate-100">
                      <td className="py-2">{i.item}</td>
                      <td className="py-2">{i.qty}</td>
                      <td className={`py-2 ${received > i.qty ? 'text-rose-600 font-semibold' : ''}`}>{received}</td>
                      <td className="py-2">{fmt(i.unitPrice)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {(user.role === 'requester' || isFinance) && detail.po.status !== 'received' && (
            <div className="rounded-xl bg-slate-50 p-4">
              <h3 className="mb-3 font-semibold">Record goods receipt (GRN)</h3>
              <div className="grid gap-3 md:grid-cols-3">
                {detail.po.items.map((i) => (
                  <label key={i.item} className="text-sm">
                    <span className="mb-1 block text-slate-600">{i.item}</span>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      placeholder="Qty received"
                      value={grnQty[i.item] || ''}
                      onChange={(e) => setGrnQty({ ...grnQty, [i.item]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <button onClick={recordGrn} className="btn-primary mt-4">Save GRN</button>
            </div>
          )}

          {isFinance && (
            <form onSubmit={submitInvoice} className="rounded-xl bg-slate-50 p-4 space-y-3">
              <h3 className="font-semibold">Enter vendor invoice (three-way match runs on save)</h3>
              <input className="input max-w-sm" placeholder="Invoice number" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} required />
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-slate-500">
                  <tr><th className="py-2">Item</th><th className="py-2">Qty billed</th><th className="py-2">Unit price billed</th></tr>
                </thead>
                <tbody>
                  {invoiceLines.map((l, idx) => (
                    <tr key={l.item}>
                      <td className="py-1 pr-3">{l.item}</td>
                      <td className="py-1 pr-3">
                        <input className="input w-32" type="number" min="0" value={l.qty} onChange={(e) => setInvoiceLines(invoiceLines.map((x, i) => i === idx ? { ...x, qty: e.target.value } : x))} />
                      </td>
                      <td className="py-1">
                        <input className="input w-40" type="number" min="0" value={l.unitPrice} onChange={(e) => setInvoiceLines(invoiceLines.map((x, i) => i === idx ? { ...x, unitPrice: e.target.value } : x))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="btn-primary">Save invoice and match</button>
            </form>
          )}

          {detail.invoices.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-semibold">Invoices</h3>
              {detail.invoices.map((inv) => (
                <div key={inv._id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">
                      {inv.invoiceNumber} · {fmt(inv.total)}
                    </div>
                    <StatusBadge status={inv.status} />
                  </div>
                  {inv.issues.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-rose-700">
                      {inv.issues.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
