import { useEffect, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  Power,
  Eye,
  Copy,
  Edit2,
} from 'lucide-react';
import api from '../../api';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Modal, EmptyState, LoadingState, PasswordInput } from '../../components/UI';
import StatusBadge from '../../components/StatusBadge';
import { fmtDate, fmtMoney } from '../../utils';

export default function AdminCompanies() {
  const toast = useToast();
  const [companies, setCompanies] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Create company modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    slug: '',
    industry: 'general',
    email: '',
    phone: '',
    address: '',
    currency: 'PKR',
    planId: '',
    planType: 'monthly',
    subscriptionStatus: 'trial',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });
  const [saving, setSaving] = useState(false);

  // Invite link popup after creating company
  const [inviteInfo, setInviteInfo] = useState(null);

  // Renew modal
  const [renewTarget, setRenewTarget] = useState(null);
  const [renewForm, setRenewForm] = useState({
    planId: '',
    billingCycle: 'monthly',
    durationMonths: 1,
    amount: '',
    paymentMethod: 'bank_transfer',
    referenceNumber: '',
    notes: '',
  });
  const [renewing, setRenewing] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({});

  // Detail modal
  const [detail, setDetail] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const [cRes, pRes] = await Promise.all([
        api.get(`/super-admin/companies?${qs.toString()}`),
        api.get('/super-admin/plans'),
      ]);
      setCompanies(cRes.data || []);
      setPlans(pRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load companies');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const submitCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/super-admin/companies', createForm);
      setCreateOpen(false);
      toast.success(`Company "${data.company.name}" provisioned`);
      if (data.setupToken) {
        setInviteInfo({
          companyName: data.company.name,
          adminEmail: data.admin.email,
          slug: data.company.slug,
          url: `${window.location.origin}/account/setup/${data.setupToken}`,
        });
      }
      setCreateForm({
        name: '',
        slug: '',
        industry: 'general',
        email: '',
        phone: '',
        address: '',
        currency: 'PKR',
        planId: '',
        planType: 'monthly',
        subscriptionStatus: 'trial',
        adminName: '',
        adminEmail: '',
        adminPassword: '',
      });
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create company');
    } finally {
      setSaving(false);
    }
  };

  const toggleCompanyAccess = async (c) => {
    const nextActive = !c.isActive;
    try {
      await api.patch(`/super-admin/companies/${c._id}`, {
        isActive: nextActive,
        subscriptionStatus: nextActive ? 'active' : 'suspended',
      });
      toast.success(`${c.name} ${nextActive ? 'reactivated' : 'suspended (data preserved)'}`);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to toggle access');
    }
  };

  const openRenew = (c) => {
    const p = plans.find((x) => x._id === (c.plan?._id || c.plan));
    setRenewTarget(c);
    setRenewForm({
      planId: c.plan?._id || c.plan || '',
      billingCycle: c.planType || 'monthly',
      durationMonths: c.planType === 'yearly' ? 12 : 1,
      amount: c.planType === 'yearly' ? String(p?.yearlyPrice || 0) : String(p?.monthlyPrice || 0),
      paymentMethod: 'bank_transfer',
      referenceNumber: '',
      notes: '',
    });
  };

  const submitRenew = async (e) => {
    e.preventDefault();
    if (!renewTarget) return;
    setRenewing(true);
    try {
      await api.post(`/super-admin/companies/${renewTarget._id}/renew`, {
        ...renewForm,
        durationMonths: Number(renewForm.durationMonths),
        amount: Number(renewForm.amount),
      });
      toast.success(`Subscription renewed for ${renewTarget.name}`);
      setRenewTarget(null);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Renewal failed');
    } finally {
      setRenewing(false);
    }
  };

  const openEdit = (c) => {
    setEditTarget(c);
    setEditForm({
      name: c.name,
      industry: c.industry,
      email: c.email || '',
      phone: c.phone || '',
      maxUsers: c.maxUsers,
      planId: c.plan?._id || c.plan || '',
      subscriptionStatus: c.subscriptionStatus,
      licenseExpiry: c.licenseExpiry ? new Date(c.licenseExpiry).toISOString().slice(0, 10) : '',
    });
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await api.patch(`/super-admin/companies/${editTarget._id}`, editForm);
      toast.success('Company updated');
      setEditTarget(null);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id) => {
    try {
      const { data } = await api.get(`/super-admin/companies/${id}`);
      setDetail(data);
    } catch {
      toast.error('Failed to load company details');
    }
  };

  const copyText = async (txt) => {
    try {
      await navigator.clipboard.writeText(txt);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Copy manually');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SaaS Tenants"
        title="Companies & License Control"
        subtitle="Onboard client companies, invite primary Company Admins, toggle license access ON/OFF, and verify monthly renewals."
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add New Company
          </button>
        }
      />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="relative flex-1"
        >
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search company name, workspace code, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </form>
        <select className="input sm:w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="expired">Expired</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading tenant companies..." />
      ) : companies.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Building2}
            title="No companies registered"
            description="Create your first tenant company to generate its isolated workspace and Company Admin invitation."
            action={
              <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Add New Company
              </button>
            }
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Company</th>
                  <th className="table-th">Plan</th>
                  <th className="table-th">Users / POs</th>
                  <th className="table-th">Expiry</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Controls</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c._id} className="table-row">
                    <td className="table-td">
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono text-blue-700">{c.slug}</span> · {c.email || '—'}
                      </div>
                    </td>
                    <td className="table-td text-xs">
                      <div className="font-medium text-slate-800">{c.planName}</div>
                      <div className="capitalize text-slate-400">{c.planType}</div>
                    </td>
                    <td className="table-td text-xs tabular-nums">
                      <div>{c.metrics?.users || 0} / {c.maxUsers} users</div>
                      <div className="text-slate-400">{c.metrics?.purchaseOrders || 0} POs</div>
                    </td>
                    <td className="table-td text-xs whitespace-nowrap">{fmtDate(c.licenseExpiry)}</td>
                    <td className="table-td">
                      <StatusBadge status={c.isActive ? c.subscriptionStatus : 'suspended'} />
                    </td>
                    <td className="table-td">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" className="btn-ghost p-1.5" title="View Details" onClick={() => openDetail(c._id)}>
                          <Eye className="h-4 w-4" />
                        </button>
                        <button type="button" className="btn-ghost p-1.5" title="Edit" onClick={() => openEdit(c)}>
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button type="button" className="btn-ghost p-1.5 text-emerald-700" title="Verify Payment & Renew" onClick={() => openRenew(c)}>
                          <RefreshCw className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className={`btn-ghost p-1.5 ${c.isActive ? 'text-rose-600' : 'text-emerald-700'}`}
                          title={c.isActive ? 'Suspend License' : 'Activate License'}
                          onClick={() => toggleCompanyAccess(c)}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Company Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Onboard New Tenant Company"
        subtitle="Creates an isolated workspace and invites the primary Company Admin (leave password blank to generate a setup link)."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={submitCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Company Name</label>
              <input className="input" value={createForm.name} onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))} placeholder="Al-Shifa Medical Store" required />
            </div>
            <div>
              <label className="label">Workspace Code / Slug (Optional)</label>
              <input className="input font-mono" value={createForm.slug} onChange={(e) => setCreateForm((p) => ({ ...p, slug: e.target.value }))} placeholder="al-shifa" />
            </div>
            <div>
              <label className="label">Industry</label>
              <select className="input" value={createForm.industry} onChange={(e) => setCreateForm((p) => ({ ...p, industry: e.target.value }))}>
                <option value="general">General</option>
                <option value="pharmaceutical">Medical / Pharma</option>
                <option value="it">IT & Tech</option>
                <option value="manufacturing">Manufacturing</option>
                <option value="construction">Construction</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="label">Plan</label>
              <select className="input" value={createForm.planId} onChange={(e) => setCreateForm((p) => ({ ...p, planId: e.target.value }))}>
                <option value="">Default Starter Plan</option>
                {plans.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({fmtMoney(p.monthlyPrice, p.currency)}/mo)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Initial Status</label>
              <select className="input" value={createForm.subscriptionStatus} onChange={(e) => setCreateForm((p) => ({ ...p, subscriptionStatus: e.target.value }))}>
                <option value="trial">Trial (14 days)</option>
                <option value="active">Active</option>
              </select>
            </div>
            <div>
              <label className="label">Billing Cycle</label>
              <select className="input" value={createForm.planType} onChange={(e) => setCreateForm((p) => ({ ...p, planType: e.target.value }))}>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-900">Primary Company Admin Account</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Admin Full Name</label>
                <input className="input bg-white" value={createForm.adminName} onChange={(e) => setCreateForm((p) => ({ ...p, adminName: e.target.value }))} required />
              </div>
              <div>
                <label className="label">Admin Email</label>
                <input type="email" className="input bg-white" value={createForm.adminEmail} onChange={(e) => setCreateForm((p) => ({ ...p, adminEmail: e.target.value }))} required />
              </div>
            </div>
            <div>
              <label className="label">Direct Password (Optional — blank sends invite link)</label>
              <PasswordInput
                minLength={8}
                className="input bg-white"
                value={createForm.adminPassword}
                onChange={(e) => setCreateForm((p) => ({ ...p, adminPassword: e.target.value }))}
                placeholder="Leave blank to generate secure setup link"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Provisioning...' : 'Create Company'}</button>
          </div>
        </form>
      </Modal>

      {/* Renew Subscription Modal */}
      <Modal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        title={`Verify Payment & Renew — ${renewTarget?.name || ''}`}
        subtitle="Extending a license never deletes tenant data; suspended companies reactivate immediately."
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitRenew} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Plan</label>
              <select className="input" value={renewForm.planId} onChange={(e) => setRenewForm((p) => ({ ...p, planId: e.target.value }))}>
                {plans.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Billing Cycle</label>
              <select
                className="input"
                value={renewForm.billingCycle}
                onChange={(e) =>
                  setRenewForm((p) => ({ ...p, billingCycle: e.target.value, durationMonths: e.target.value === 'yearly' ? 12 : 1 }))
                }
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <label className="label">Duration (Months)</label>
              <input type="number" min="1" className="input" value={renewForm.durationMonths} onChange={(e) => setRenewForm((p) => ({ ...p, durationMonths: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Verified Amount ({renewTarget?.currency || 'PKR'})</label>
              <input type="number" min="0" className="input" value={renewForm.amount} onChange={(e) => setRenewForm((p) => ({ ...p, amount: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Payment Method</label>
              <select className="input" value={renewForm.paymentMethod} onChange={(e) => setRenewForm((p) => ({ ...p, paymentMethod: e.target.value }))}>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="online">Online</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="label">Reference / Receipt #</label>
              <input className="input" value={renewForm.referenceNumber} onChange={(e) => setRenewForm((p) => ({ ...p, referenceNumber: e.target.value }))} placeholder="TXN-98421" />
            </div>
          </div>
          <div>
            <label className="label">Notes</label>
            <input className="input" value={renewForm.notes} onChange={(e) => setRenewForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Payment verified via bank statement" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setRenewTarget(null)} disabled={renewing}>Cancel</button>
            <button type="submit" className="btn-success" disabled={renewing}>{renewing ? 'Renewing...' : 'Verify & Renew License'}</button>
          </div>
        </form>
      </Modal>

      {/* Edit Company Modal */}
      <Modal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title={`Edit ${editTarget?.name || ''}`} maxWidth="max-w-lg">
        <form onSubmit={submitEdit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Company Name</label>
              <input className="input" value={editForm.name || ''} onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Status</label>
              <select className="input" value={editForm.subscriptionStatus || 'active'} onChange={(e) => setEditForm((p) => ({ ...p, subscriptionStatus: e.target.value }))}>
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="expired">Expired</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div>
              <label className="label">Max Users</label>
              <input type="number" min="1" className="input" value={editForm.maxUsers || 10} onChange={(e) => setEditForm((p) => ({ ...p, maxUsers: Number(e.target.value) }))} />
            </div>
            <div>
              <label className="label">License Expiry</label>
              <input type="date" className="input" value={editForm.licenseExpiry || ''} onChange={(e) => setEditForm((p) => ({ ...p, licenseExpiry: e.target.value }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setEditTarget(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>Save Changes</button>
          </div>
        </form>
      </Modal>

      {/* Company Detail Modal */}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.company?.name || 'Company'} maxWidth="max-w-3xl">
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-slate-400">Users</div>
                <div className="mt-1 text-lg font-bold text-slate-900">{detail.users?.length || 0} / {detail.company?.maxUsers}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-slate-400">Requisitions</div>
                <div className="mt-1 text-lg font-bold text-slate-900">{detail.metrics?.requisitions || 0}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-slate-400">Purchase Orders</div>
                <div className="mt-1 text-lg font-bold text-slate-900">{detail.metrics?.purchaseOrders || 0}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-slate-400">Invoices</div>
                <div className="mt-1 text-lg font-bold text-slate-900">{detail.metrics?.invoices || 0}</div>
              </div>
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-slate-900">Users</h3>
              <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                {(detail.users || []).map((u) => (
                  <div key={u._id} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <span className="font-semibold text-slate-800">{u.name}</span> <span className="text-slate-400">({u.email})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="capitalize text-slate-500">{u.role}</span>
                      <StatusBadge status={u.active ? 'active' : 'inactive'} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Setup Link Modal */}
      <Modal
        open={Boolean(inviteInfo)}
        onClose={() => setInviteInfo(null)}
        title="Company Admin Setup Link Ready"
        subtitle={inviteInfo ? `Share securely with ${inviteInfo.adminEmail} for workspace "${inviteInfo.slug}".` : ''}
        maxWidth="max-w-lg"
      >
        {inviteInfo && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              When the Company Admin opens this link, they will set their password and immediately access their isolated workspace.
            </p>
            <div className="flex gap-2">
              <input className="input font-mono text-xs" value={inviteInfo.url} readOnly />
              <button type="button" className="btn-primary shrink-0" onClick={() => copyText(inviteInfo.url)}>
                <Copy className="h-4 w-4" />
                Copy
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
