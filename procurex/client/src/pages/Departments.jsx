import { useEffect, useState } from 'react';
import { Plus, Network, Edit2 } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtMoney } from '../utils';

const BLANK = { name: '', code: '', description: '', budget: 0, head: '', active: true };

export default function Departments() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';

  const [list, setList] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [dRes, uRes] = await Promise.all([api.get('/departments'), api.get('/users')]);
      setList(dRes.data);
      setUsers(uRes.data.filter((u) => u.active));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(BLANK);
    setModalOpen(true);
  };

  const openEdit = (d) => {
    setEditing(d);
    setForm({
      name: d.name,
      code: d.code || '',
      description: d.description || '',
      budget: d.budget || 0,
      head: d.head?._id || '',
      active: d.active !== false,
    });
    setModalOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { ...form, budget: Number(form.budget || 0), head: form.head || null };
      if (editing) {
        await api.patch(`/departments/${editing._id}`, payload);
        toast.success('Department updated');
      } else {
        await api.post('/departments', payload);
        toast.success('Department created');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save department');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Organization"
        title="Departments"
        subtitle="Organize cost centers, department heads, and procurement budgets."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Department
          </button>
        }
      />

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingState />
        ) : list.length === 0 ? (
          <EmptyState
            icon={Network}
            title="No departments configured"
            description="Create departments such as IT, Administration, Pharmacy, or Operations."
            action={
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add Department
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Department</th>
                  <th className="table-th">Code</th>
                  <th className="table-th">Department Head</th>
                  <th className="table-th text-right">Budget</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d._id} className="table-row">
                    <td className="table-td">
                      <div className="font-medium text-slate-900">{d.name}</div>
                      {d.description && <div className="text-xs text-slate-500">{d.description}</div>}
                    </td>
                    <td className="table-td font-mono text-xs text-slate-500">{d.code || '—'}</td>
                    <td className="table-td">{d.head?.name || 'Unassigned'}</td>
                    <td className="table-td text-right tabular-nums">{fmtMoney(d.budget, currency)}</td>
                    <td className="table-td"><StatusBadge status={d.active ? 'active' : 'inactive'} /></td>
                    <td className="table-td text-right">
                      <button type="button" className="btn-ghost" onClick={() => openEdit(d)}>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Department' : 'Create Department'} maxWidth="max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">Name *</label>
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Code</label>
              <input className="input" placeholder="e.g. IT" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Department Head</label>
              <select className="input" value={form.head} onChange={(e) => setForm({ ...form, head: e.target.value })}>
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>{u.name} ({u.email})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Budget ({currency})</label>
              <input className="input" type="number" min="0" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input min-h-[70px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active department
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
