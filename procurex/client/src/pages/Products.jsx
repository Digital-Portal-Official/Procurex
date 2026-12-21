import { useEffect, useState } from 'react';
import { Plus, Search, Package, Edit2 } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtMoney } from '../utils';

const BLANK = { name: '', sku: '', category: '', unit: 'pcs', price: '', taxRate: 0, description: '', active: true };

export default function Products() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get('/products', { params: search ? { search } : {} });
      setList(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...BLANK, taxRate: user?.company?.settings?.defaultTaxRate || 0 });
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku || '',
      category: p.category,
      unit: p.unit || 'pcs',
      price: p.price,
      taxRate: p.taxRate || 0,
      description: p.description || '',
      active: p.active !== false,
    });
    setModalOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { ...form, price: Number(form.price), taxRate: Number(form.taxRate || 0) };
      if (editing) {
        await api.patch(`/products/${editing._id}`, payload);
        toast.success('Product updated');
      } else {
        await api.post('/products', payload);
        toast.success('Product added to catalog');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save product');
    } finally {
      setBusy(false);
    }
  };

  const filtered = list.filter((p) =>
    `${p.name} ${p.category} ${p.sku}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Directory & Catalog"
        title="Product Catalog"
        subtitle="Standardized items and approved reference prices used in purchase requisitions."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Search name, SKU, or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="text-xs text-slate-500">{filtered.length} product(s)</span>
        </div>

        {loading ? (
          <LoadingState />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products in catalog"
            description="Add products here so requesters can raise purchase requisitions with approved reference prices."
            action={
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add First Product
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Product</th>
                  <th className="table-th">SKU</th>
                  <th className="table-th">Category</th>
                  <th className="table-th">Unit</th>
                  <th className="table-th text-right">Reference Price</th>
                  <th className="table-th text-right">Tax %</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p._id} className="table-row">
                    <td className="table-td">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      {p.description && <div className="text-xs text-slate-500">{p.description}</div>}
                    </td>
                    <td className="table-td font-mono text-xs text-slate-500">{p.sku || '—'}</td>
                    <td className="table-td">{p.category}</td>
                    <td className="table-td">{p.unit}</td>
                    <td className="table-td text-right font-medium tabular-nums">{fmtMoney(p.price, currency)}</td>
                    <td className="table-td text-right tabular-nums">{p.taxRate || 0}%</td>
                    <td className="table-td"><StatusBadge status={p.active ? 'active' : 'inactive'} /></td>
                    <td className="table-td text-right">
                      <button type="button" className="btn-ghost" onClick={() => openEdit(p)}>
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Product' : 'Add Catalog Product'} maxWidth="max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Product Name *</label>
            <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Category *</label>
              <input className="input" required placeholder="e.g. IT Hardware, Medicines" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
            <div>
              <label className="label">SKU / Code</label>
              <input className="input" placeholder="e.g. IT-KBD-01" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Unit</label>
              <input className="input" placeholder="pcs, box, kg" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
            <div>
              <label className="label">Unit Price ({currency}) *</label>
              <input className="input" type="number" min="0" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div>
              <label className="label">Tax Rate (%)</label>
              <input className="input" type="number" min="0" max="100" step="0.1" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input min-h-[70px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active (available in new requisitions)
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving...' : editing ? 'Save Changes' : 'Add Product'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
