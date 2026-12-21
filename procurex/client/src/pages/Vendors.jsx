import { useEffect, useState } from 'react';
import { Plus, Search, Building2, Edit2, Eye } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState, PakistaniPhoneInput } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtMoney, hasRole } from '../utils';

const BLANK = {
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  taxId: '',
  category: '',
  paymentTerms: 'Net 30',
  status: 'active',
  notes: '',
  bankDetails: { bankName: '', accountTitle: '', accountNumber: '', iban: '' },
};

export default function Vendors() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.company?.currency || 'PKR';
  const canManage = hasRole(user, ['procurement_officer', 'finance_manager', 'company_admin']);

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get('/vendors');
      setList(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load vendors');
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

  const openEdit = (v) => {
    setEditing(v);
    setForm({
      name: v.name || '',
      contactPerson: v.contactPerson || '',
      email: v.email || '',
      phone: v.phone || '',
      address: v.address || '',
      taxId: v.taxId || '',
      category: v.category || '',
      paymentTerms: v.paymentTerms || 'Net 30',
      status: v.status || 'active',
      notes: v.notes || '',
      bankDetails: {
        bankName: v.bankDetails?.bankName || '',
        accountTitle: v.bankDetails?.accountTitle || '',
        accountNumber: v.bankDetails?.accountNumber || '',
        iban: v.bankDetails?.iban || '',
      },
    });
    setModalOpen(true);
  };

  const openDetail = async (id) => {
    try {
      const { data } = await api.get(`/vendors/${id}`);
      setDetail(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load vendor profile');
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await api.patch(`/vendors/${editing._id}`, form);
        toast.success('Vendor updated');
      } else {
        await api.post('/vendors', form);
        toast.success('Vendor registered');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save vendor');
    } finally {
      setBusy(false);
    }
  };

  const filtered = list.filter((v) =>
    `${v.name} ${v.contactPerson} ${v.email} ${v.category}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Directory & Catalog"
        title="Vendors"
        subtitle="Manage approved suppliers, tax & banking records, payment terms, and order history."
        actions={
          canManage && (
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Vendor
            </button>
          )
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search vendors..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <span className="text-xs text-slate-500">{filtered.length} supplier(s)</span>
        </div>

        {loading ? (
          <LoadingState />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No vendors registered"
            description="Register suppliers to request quotations and issue purchase orders."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Vendor</th>
                  <th className="table-th">Contact Person</th>
                  <th className="table-th">Email / Phone</th>
                  <th className="table-th">Terms</th>
                  <th className="table-th">Tax ID</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => (
                  <tr key={v._id} className="table-row">
                    <td className="table-td">
                      <div className="font-medium text-slate-900">{v.name}</div>
                      {v.category && <div className="text-xs text-slate-500">{v.category}</div>}
                    </td>
                    <td className="table-td">{v.contactPerson || '—'}</td>
                    <td className="table-td">
                      <div className="text-xs">{v.email || '—'}</div>
                      <div className="text-xs text-slate-400">{v.phone || ''}</div>
                    </td>
                    <td className="table-td">{v.paymentTerms || 'Net 30'}</td>
                    <td className="table-td font-mono text-xs">{v.taxId || '—'}</td>
                    <td className="table-td"><StatusBadge status={v.status || 'active'} /></td>
                    <td className="table-td text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" className="btn-ghost" onClick={() => openDetail(v._id)}>
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                        {canManage && (
                          <button type="button" className="btn-ghost" onClick={() => openEdit(v)}>
                            <Edit2 className="h-3.5 w-3.5" /> Edit
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Vendor' : 'Register Vendor'} maxWidth="max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Vendor / Company Name *</label>
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Contact Person</label>
              <input className="input" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label">Phone</label>
              <PakistaniPhoneInput value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
              <p className="mt-1 text-xs text-slate-500">Pakistan format: +92 followed by up to 10 digits.</p>
            </div>
            <div>
              <label className="label">Category</label>
              <input className="input" placeholder="e.g. IT Supplies, Pharma" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
            <div>
              <label className="label">Tax ID / NTN</label>
              <input className="input" value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} />
            </div>
            <div>
              <label className="label">Payment Terms</label>
              <input className="input" value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} />
            </div>
            <div>
              <label className="label">Status</label>
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="blacklisted">Blacklisted</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Address</label>
            <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-600">Bank Details (Optional)</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="input" placeholder="Bank Name" value={form.bankDetails.bankName} onChange={(e) => setForm({ ...form, bankDetails: { ...form.bankDetails, bankName: e.target.value } })} />
              <input className="input" placeholder="Account Title" value={form.bankDetails.accountTitle} onChange={(e) => setForm({ ...form, bankDetails: { ...form.bankDetails, accountTitle: e.target.value } })} />
              <input className="input" placeholder="Account Number" value={form.bankDetails.accountNumber} onChange={(e) => setForm({ ...form, bankDetails: { ...form.bankDetails, accountNumber: e.target.value } })} />
              <input className="input" placeholder="IBAN" value={form.bankDetails.iban} onChange={(e) => setForm({ ...form, bankDetails: { ...form.bankDetails, iban: e.target.value } })} />
            </div>
          </div>

          <div>
            <label className="label">Notes</label>
            <textarea className="input min-h-[64px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving...' : 'Save Vendor'}</button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.vendor?.name || 'Vendor Details'} subtitle="Profile and transaction history" maxWidth="max-w-2xl">
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div><span className="text-xs text-slate-500">Contact</span><p className="font-medium">{detail.vendor.contactPerson || '—'}</p></div>
              <div><span className="text-xs text-slate-500">Email / Phone</span><p className="font-medium">{detail.vendor.email || '—'} {detail.vendor.phone ? `· ${detail.vendor.phone}` : ''}</p></div>
              <div><span className="text-xs text-slate-500">Tax ID / Terms</span><p className="font-medium">{detail.vendor.taxId || '—'} · {detail.vendor.paymentTerms || 'Net 30'}</p></div>
              <div><span className="text-xs text-slate-500">Total Historical Spend</span><p className="font-bold text-[#0f1f3d]">{fmtMoney(detail.totalSpend, currency)}</p></div>
            </div>

            {detail.vendor.bankDetails?.bankName && (
              <div className="rounded-lg border border-slate-200 p-4 text-xs">
                <p className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Banking</p>
                <p>{detail.vendor.bankDetails.bankName} — {detail.vendor.bankDetails.accountTitle}</p>
                <p className="font-mono text-slate-600">{detail.vendor.bankDetails.accountNumber} {detail.vendor.bankDetails.iban ? `/ ${detail.vendor.bankDetails.iban}` : ''}</p>
              </div>
            )}

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent Purchase Orders ({detail.purchaseOrders.length})</h4>
              {detail.purchaseOrders.length === 0 ? (
                <p className="text-xs text-slate-400">No purchase orders with this vendor yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detail.purchaseOrders.map((po) => (
                    <div key={po._id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <span className="font-mono font-semibold text-blue-700">{po.poNumber}</span>
                      <span>{fmtDate(po.createdAt)}</span>
                      <span className="font-medium tabular-nums">{fmtMoney(po.total, currency)}</span>
                      <StatusBadge status={po.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
