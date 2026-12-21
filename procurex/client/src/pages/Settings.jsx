import { useEffect, useState } from 'react';
import { Building2, Sliders, ShieldAlert, CreditCard, Plus, Trash2, Save } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, LoadingState, PakistaniPhoneInput } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { fmtDate, fmtMoney, roleLabel } from '../utils';

const APPROVER_ROLES = [
  { value: 'approver', label: 'Approver' },
  { value: 'finance_manager', label: 'Finance Manager' },
  { value: 'company_admin', label: 'Company Admin' },
];

export default function Settings() {
  const { refreshMe } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [company, setCompany] = useState(null);
  const [policies, setPolicies] = useState([]);
  const [subInfo, setSubInfo] = useState(null);

  const [profileForm, setProfileForm] = useState({
    name: '',
    industry: 'general',
    email: '',
    phone: '',
    address: '',
    taxId: '',
    currency: 'PKR',
    settings: {
      defaultTaxRate: 0,
      defaultPaymentTerms: 'Net 30',
      poTerms: '',
      deliveryAddress: '',
      holdPaymentOnMismatch: true,
      requireQuotationBeforePO: false,
      allowPriceTolerancePercent: 0,
    },
  });

  // Approval policy modal
  const [policyModal, setPolicyModal] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    name: '',
    minAmount: 0,
    maxAmount: '',
    levels: [{ label: 'Manager Approval', role: 'approver' }],
  });

  const load = async () => {
    setLoading(true);
    try {
      const [pRes, polRes, sRes] = await Promise.all([
        api.get('/company/profile'),
        api.get('/approval-policies'),
        api.get('/company/subscription'),
      ]);
      const c = pRes.data.company;
      setCompany(c);
      setProfileForm({
        name: c.name || '',
        industry: c.industry || 'general',
        email: c.email || '',
        phone: c.phone || '',
        address: c.address || '',
        taxId: c.taxId || '',
        currency: c.currency || 'PKR',
        settings: {
          defaultTaxRate: c.settings?.defaultTaxRate ?? 0,
          defaultPaymentTerms: c.settings?.defaultPaymentTerms || 'Net 30',
          poTerms: c.settings?.poTerms || '',
          deliveryAddress: c.settings?.deliveryAddress || '',
          holdPaymentOnMismatch: c.settings?.holdPaymentOnMismatch !== false,
          requireQuotationBeforePO: Boolean(c.settings?.requireQuotationBeforePO),
          allowPriceTolerancePercent: c.settings?.allowPriceTolerancePercent ?? 0,
        },
      });
      setPolicies(polRes.data || []);
      setSubInfo(sRes.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load company settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/company/profile', profileForm);
      await refreshMe();
      toast.success('Company settings saved');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const addPolicyLevel = () => {
    setPolicyForm((p) => ({
      ...p,
      levels: [...p.levels, { label: `Level ${p.levels.length + 1} Approval`, role: 'finance_manager' }],
    }));
  };

  const savePolicy = async (e) => {
    e.preventDefault();
    try {
      await api.post('/approval-policies', {
        name: policyForm.name,
        minAmount: Number(policyForm.minAmount),
        maxAmount: policyForm.maxAmount === '' ? null : Number(policyForm.maxAmount),
        levels: policyForm.levels,
      });
      toast.success('Approval policy created');
      setPolicyModal(false);
      setPolicyForm({ name: '', minAmount: 0, maxAmount: '', levels: [{ label: 'Manager Approval', role: 'approver' }] });
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create policy');
    }
  };

  const deletePolicy = async (id) => {
    try {
      await api.delete(`/approval-policies/${id}`);
      toast.success('Policy removed');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete policy');
    }
  };

  if (loading) return <LoadingState label="Loading workspace settings..." />;

  const tabs = [
    { id: 'profile', label: 'Company Profile', icon: Building2 },
    { id: 'rules', label: 'Procurement Rules', icon: Sliders },
    { id: 'approvals', label: 'Approval Policies', icon: ShieldAlert },
    { id: 'billing', label: 'Subscription & Billing', icon: CreditCard },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Workspace Settings"
        subtitle="Configure company details, procurement controls, approval thresholds, and inspect your SaaS subscription."
      />

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.id ? 'bg-[#0f1f3d] text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <form onSubmit={saveProfile} className="card-padded space-y-5 max-w-3xl">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Company Name</label>
              <input className="input" value={profileForm.name} onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Industry</label>
              <select className="input" value={profileForm.industry} onChange={(e) => setProfileForm((p) => ({ ...p, industry: e.target.value }))}>
                <option value="general">General Business</option>
                <option value="pharmaceutical">Medical / Pharmaceutical</option>
                <option value="it">IT & Software</option>
                <option value="manufacturing">Manufacturing</option>
                <option value="construction">Construction</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="label">Company Email</label>
              <input type="email" className="input" value={profileForm.email} onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))} />
            </div>
            <div>
              <label className="label">Phone</label>
              <PakistaniPhoneInput value={profileForm.phone} onChange={(phone) => setProfileForm((p) => ({ ...p, phone }))} />
              <p className="mt-1 text-xs text-slate-500">Pakistan format: +92 followed by up to 10 digits.</p>
            </div>
            <div>
              <label className="label">Tax / NTN ID</label>
              <input className="input" value={profileForm.taxId} onChange={(e) => setProfileForm((p) => ({ ...p, taxId: e.target.value }))} />
            </div>
            <div>
              <label className="label">Currency</label>
              <input className="input uppercase" maxLength={5} value={profileForm.currency} onChange={(e) => setProfileForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))} />
            </div>
          </div>
          <div>
            <label className="label">Business Address</label>
            <textarea className="input min-h-[80px]" value={profileForm.address} onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))} />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

      {tab === 'rules' && (
        <form onSubmit={saveProfile} className="card-padded space-y-5 max-w-3xl">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Default Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                className="input"
                value={profileForm.settings.defaultTaxRate}
                onChange={(e) => setProfileForm((p) => ({ ...p, settings: { ...p.settings, defaultTaxRate: Number(e.target.value) } }))}
              />
            </div>
            <div>
              <label className="label">3-Way Match Price Tolerance (%)</label>
              <input
                type="number"
                min="0"
                max="20"
                step="0.1"
                className="input"
                value={profileForm.settings.allowPriceTolerancePercent}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, settings: { ...p.settings, allowPriceTolerancePercent: Number(e.target.value) } }))
                }
              />
            </div>
            <div>
              <label className="label">Default Payment Terms</label>
              <input
                className="input"
                value={profileForm.settings.defaultPaymentTerms}
                onChange={(e) => setProfileForm((p) => ({ ...p, settings: { ...p.settings, defaultPaymentTerms: e.target.value } }))}
              />
            </div>
            <div>
              <label className="label">Default Delivery Address</label>
              <input
                className="input"
                value={profileForm.settings.deliveryAddress}
                onChange={(e) => setProfileForm((p) => ({ ...p, settings: { ...p.settings, deliveryAddress: e.target.value } }))}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-lg bg-slate-50 p-4 text-sm">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1"
                checked={profileForm.settings.holdPaymentOnMismatch}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, settings: { ...p.settings, holdPaymentOnMismatch: e.target.checked } }))
                }
              />
              <span>
                <span className="font-semibold text-slate-900">Automatically hold payment on 3-way match mismatch</span>
                <span className="block text-xs text-slate-500">Invoices with quantity or price discrepancies enter On Hold status until resolved.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1"
                checked={profileForm.settings.requireQuotationBeforePO}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, settings: { ...p.settings, requireQuotationBeforePO: e.target.checked } }))
                }
              />
              <span>
                <span className="font-semibold text-slate-900">Require a selected quotation before creating a PO</span>
                <span className="block text-xs text-slate-500">Enforces competitive bidding and documented vendor selection.</span>
              </span>
            </label>
          </div>

          <div>
            <label className="label">Standard PO Terms & Conditions</label>
            <textarea
              className="input min-h-[100px]"
              value={profileForm.settings.poTerms}
              onChange={(e) => setProfileForm((p) => ({ ...p, settings: { ...p.settings, poTerms: e.target.value } }))}
              placeholder="Printed at the bottom of generated purchase orders..."
            />
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Rules'}
            </button>
          </div>
        </form>
      )}

      {tab === 'approvals' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600">Define spending thresholds and multi-level approval chains for requisitions.</p>
            <button type="button" className="btn-primary text-xs" onClick={() => setPolicyModal(true)}>
              <Plus className="h-4 w-4" />
              New Policy
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {policies.map((pol) => (
              <div key={pol._id} className="card-padded space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-900">{pol.name}</h3>
                    <p className="text-xs text-slate-500">
                      {fmtMoney(pol.minAmount, company?.currency || 'PKR')} —{' '}
                      {pol.maxAmount === null || pol.maxAmount === undefined ? 'No upper limit' : fmtMoney(pol.maxAmount, company?.currency || 'PKR')}
                    </p>
                  </div>
                  <button type="button" className="btn-ghost p-1.5 text-rose-600" onClick={() => deletePolicy(pol._id)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(pol.levels || []).map((lvl) => (
                    <span key={lvl.level} className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 ring-1 ring-inset ring-blue-200">
                      L{lvl.level}: {lvl.label || roleLabel(lvl.role)} ({roleLabel(lvl.role)})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'billing' && subInfo && (
        <div className="space-y-6">
          <div className="card-padded flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Active Subscription</p>
              <h2 className="mt-1 text-xl font-bold text-slate-900">{subInfo.company?.planName || 'Starter'} Plan</h2>
              <p className="mt-1 text-xs text-slate-500">
                Billing cycle: <span className="capitalize font-medium">{subInfo.company?.planType || 'monthly'}</span> · Expires:{' '}
                <span className="font-medium text-slate-800">{fmtDate(subInfo.company?.licenseExpiry)}</span> · Active seats:{' '}
                <span className="font-medium text-slate-800">
                  {subInfo.activeUsers} / {subInfo.company?.maxUsers}
                </span>
              </p>
            </div>
            <StatusBadge status={subInfo.company?.subscriptionStatus || 'active'} />
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-sm font-semibold text-slate-900">Payment & Renewal History</h3>
            </div>
            {(subInfo.payments || []).length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400">No subscription payment records yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="table-head">
                  <tr>
                    <th className="table-th">Date</th>
                    <th className="table-th">Cycle</th>
                    <th className="table-th">Method</th>
                    <th className="table-th">Reference</th>
                    <th className="table-th text-right">Amount</th>
                    <th className="table-th">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {subInfo.payments.map((p) => (
                    <tr key={p._id} className="table-row">
                      <td className="table-td text-xs">{fmtDate(p.paidAt || p.createdAt)}</td>
                      <td className="table-td capitalize text-xs">{p.billingCycle}</td>
                      <td className="table-td capitalize text-xs">{String(p.paymentMethod || '').replace(/_/g, ' ')}</td>
                      <td className="table-td text-xs font-mono">{p.referenceNumber || '—'}</td>
                      <td className="table-td text-right font-semibold tabular-nums">{fmtMoney(p.amount, p.currency || 'PKR')}</td>
                      <td className="table-td"><StatusBadge status={p.status === 'verified' ? 'paid' : p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      <Modal open={policyModal} onClose={() => setPolicyModal(false)} title="Create Approval Policy" maxWidth="max-w-lg">
        <form onSubmit={savePolicy} className="space-y-4">
          <div>
            <label className="label">Policy Name</label>
            <input className="input" value={policyForm.name} onChange={(e) => setPolicyForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g., High-Value IT Purchases" required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Min Amount</label>
              <input type="number" min="0" className="input" value={policyForm.minAmount} onChange={(e) => setPolicyForm((p) => ({ ...p, minAmount: e.target.value }))} required />
            </div>
            <div>
              <label className="label">Max Amount (Blank = Unlimited)</label>
              <input type="number" min="0" className="input" value={policyForm.maxAmount} onChange={(e) => setPolicyForm((p) => ({ ...p, maxAmount: e.target.value }))} />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="label mb-0">Approval Levels</label>
              <button type="button" className="text-xs font-medium text-blue-700 hover:underline" onClick={addPolicyLevel}>
                + Add Level
              </button>
            </div>
            {policyForm.levels.map((lvl, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  className="input flex-1 text-xs"
                  value={lvl.label}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      levels: p.levels.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)),
                    }))
                  }
                  placeholder="Step label"
                />
                <select
                  className="input w-44 text-xs"
                  value={lvl.role}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      levels: p.levels.map((x, i) => (i === idx ? { ...x, role: e.target.value } : x)),
                    }))
                  }
                >
                  {APPROVER_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                {policyForm.levels.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPolicyForm((p) => ({ ...p, levels: p.levels.filter((_, i) => i !== idx) }))}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setPolicyModal(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Create Policy</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
