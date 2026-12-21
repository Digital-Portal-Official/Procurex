import { useEffect, useState } from 'react';
import { Layers, Plus, Edit2, Check } from 'lucide-react';
import api from '../../api';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Modal, LoadingState } from '../../components/UI';
import StatusBadge from '../../components/StatusBadge';
import { fmtMoney } from '../../utils';

export default function AdminPlans() {
  const toast = useToast();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    monthlyPrice: 0,
    yearlyPrice: 0,
    maxUsers: 10,
    featuresText: '',
    isActive: true,
  });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/super-admin/plans');
      setPlans(data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load plans');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', code: '', description: '', monthlyPrice: 0, yearlyPrice: 0, maxUsers: 10, featuresText: '', isActive: true });
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name,
      code: p.code,
      description: p.description || '',
      monthlyPrice: p.monthlyPrice,
      yearlyPrice: p.yearlyPrice,
      maxUsers: p.maxUsers,
      featuresText: (p.features || []).join('\n'),
      isActive: p.isActive !== false,
    });
    setModalOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name,
      code: form.code,
      description: form.description,
      monthlyPrice: Number(form.monthlyPrice),
      yearlyPrice: Number(form.yearlyPrice),
      maxUsers: Number(form.maxUsers),
      features: form.featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      isActive: form.isActive,
    };
    try {
      if (editing) {
        await api.patch(`/super-admin/plans/${editing._id}`, payload);
        toast.success('Plan updated');
      } else {
        await api.post('/super-admin/plans', payload);
        toast.success('Plan created');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SaaS Pricing"
        title="Subscription Plans"
        subtitle="Define monthly and yearly packages, user seat limits, and included features for client companies."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Create Plan
          </button>
        }
      />

      {loading ? (
        <LoadingState label="Loading subscription plans..." />
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p._id} className="card-padded flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-blue-700" />
                      <h2 className="text-lg font-bold text-slate-900">{p.name}</h2>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{p.description || 'SaaS procurement subscription'}</p>
                  </div>
                  <StatusBadge status={p.isActive ? 'active' : 'inactive'} />
                </div>

                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">
                    {fmtMoney(p.monthlyPrice, p.currency || 'PKR')}
                    <span className="text-xs font-normal text-slate-500"> / mo</span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {fmtMoney(p.yearlyPrice, p.currency || 'PKR')} / year · Up to <span className="font-semibold text-slate-800">{p.maxUsers}</span> users
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-600">
                  {(p.features || []).map((f, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button type="button" className="btn-secondary w-full text-xs" onClick={() => openEdit(p)}>
                <Edit2 className="h-3.5 w-3.5" />
                Edit Plan
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Subscription Plan' : 'Create Subscription Plan'} maxWidth="max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Plan Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Plan Code</label>
              <input className="input font-mono" value={form.code} onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))} disabled={Boolean(editing)} placeholder="growth" required />
            </div>
            <div>
              <label className="label">Monthly Price (PKR)</label>
              <input type="number" min="0" className="input" value={form.monthlyPrice} onChange={(e) => setForm((p) => ({ ...p, monthlyPrice: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Yearly Price (PKR)</label>
              <input type="number" min="0" className="input" value={form.yearlyPrice} onChange={(e) => setForm((p) => ({ ...p, yearlyPrice: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Max Users</label>
              <input type="number" min="1" className="input" value={form.maxUsers} onChange={(e) => setForm((p) => ({ ...p, maxUsers: e.target.value }))} required />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))} />
                Plan is Active
              </label>
            </div>
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
          </div>
          <div>
            <label className="label">Features (One per line)</label>
            <textarea className="input min-h-[100px]" value={form.featuresText} onChange={(e) => setForm((p) => ({ ...p, featuresText: e.target.value }))} placeholder="Multi-level approvals&#10;3-way invoice matching&#10;Audit trail" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Plan'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
