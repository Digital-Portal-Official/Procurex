import { useEffect, useState } from 'react';
import api from '../api';

const blank = { name: '', email: '', phone: '', address: '' };

export default function Vendors() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState(blank);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const load = () => api.get('/vendors').then((r) => setList(r.data));
  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post('/vendors', form);
      setForm(blank);
      setMsg({ type: 'ok', text: 'Vendor added' });
      load();
    } catch (err) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Could not add vendor' });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Vendors</h1>
        <p className="text-sm text-slate-500">Suppliers you buy from. Purchase Orders are created against these.</p>
      </div>

      {msg.text && (
        <div className={`rounded-lg px-4 py-2 text-sm ${msg.type === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
          {msg.text}
        </div>
      )}

      <form onSubmit={create} className="card grid gap-4 p-6 md:grid-cols-2">
        <input className="input" placeholder="Vendor / company name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input className="input" type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <input className="input" placeholder="Address / city" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <div className="md:col-span-2">
          <button className="btn-primary">Add vendor</button>
        </div>
      </form>

      <div className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3">Name</th>
              <th className="px-6 py-3">Email</th>
              <th className="px-6 py-3">Phone</th>
              <th className="px-6 py-3">Address</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr><td colSpan={4} className="px-6 py-10 text-center text-slate-400">No vendors yet</td></tr>
            )}
            {list.map((v) => (
              <tr key={v._id} className="border-t border-slate-100">
                <td className="px-6 py-4 font-medium">{v.name}</td>
                <td className="px-6 py-4">{v.email}</td>
                <td className="px-6 py-4">{v.phone}</td>
                <td className="px-6 py-4">{v.address}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}