import { useEffect, useState } from 'react';
import { Save, Server } from 'lucide-react';
import api from '../../api';
import { useToast } from '../../context/ToastContext';
import { PageHeader, LoadingState } from '../../components/UI';

export default function AdminSettings() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    platformName: 'Ledger ProcureX',
    supportEmail: '',
    supportPhone: '',
    defaultCurrency: 'PKR',
    defaultTrialDays: 14,
    billingInstructions: '',
    allowMaintenanceMode: false,
  });

  useEffect(() => {
    api
      .get('/super-admin/settings')
      .then((r) => {
        if (r.data) {
          setForm({
            platformName: r.data.platformName || 'Ledger ProcureX',
            supportEmail: r.data.supportEmail || '',
            supportPhone: r.data.supportPhone || '',
            defaultCurrency: r.data.defaultCurrency || 'PKR',
            defaultTrialDays: r.data.defaultTrialDays || 14,
            billingInstructions: r.data.billingInstructions || '',
            allowMaintenanceMode: Boolean(r.data.allowMaintenanceMode),
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/super-admin/settings', {
        ...form,
        defaultTrialDays: Number(form.defaultTrialDays),
      });
      toast.success('Platform settings saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading platform settings..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Global Configuration"
        title="Platform Settings"
        subtitle="Manage global SaaS branding, support contact details, trial defaults, and renewal billing instructions."
      />

      <form onSubmit={submit} className="card-padded max-w-2xl space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Server className="h-4 w-4 text-blue-700" />
          <h2 className="text-sm font-semibold text-slate-900">Global Defaults</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Platform Name</label>
            <input className="input" value={form.platformName} onChange={(e) => setForm((p) => ({ ...p, platformName: e.target.value }))} />
          </div>
          <div>
            <label className="label">Default Currency</label>
            <input className="input uppercase" maxLength={5} value={form.defaultCurrency} onChange={(e) => setForm((p) => ({ ...p, defaultCurrency: e.target.value.toUpperCase() }))} />
          </div>
          <div>
            <label className="label">Support Email</label>
            <input type="email" className="input" value={form.supportEmail} onChange={(e) => setForm((p) => ({ ...p, supportEmail: e.target.value }))} placeholder="support@procurex.com" />
          </div>
          <div>
            <label className="label">Support Phone / WhatsApp</label>
            <input className="input" value={form.supportPhone} onChange={(e) => setForm((p) => ({ ...p, supportPhone: e.target.value }))} placeholder="+92 300 0000000" />
          </div>
          <div>
            <label className="label">Default Trial Days</label>
            <input type="number" min="1" max="365" className="input" value={form.defaultTrialDays} onChange={(e) => setForm((p) => ({ ...p, defaultTrialDays: e.target.value }))} />
          </div>
        </div>

        <div>
          <label className="label">Renewal / Bank Transfer Instructions</label>
          <textarea
            className="input min-h-[100px]"
            value={form.billingInstructions}
            onChange={(e) => setForm((p) => ({ ...p, billingInstructions: e.target.value }))}
            placeholder="Shown to suspended/expired tenants on the subscription renewal screen..."
          />
        </div>

        <label className="flex items-start gap-3 rounded-lg bg-amber-50 p-3.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={form.allowMaintenanceMode}
            onChange={(e) => setForm((p) => ({ ...p, allowMaintenanceMode: e.target.checked }))}
          />
          <span>
            <span className="font-semibold text-amber-900">Maintenance Mode Flag</span>
            <span className="block text-amber-800/80">Use during scheduled platform upgrades.</span>
          </span>
        </label>

        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Platform Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
