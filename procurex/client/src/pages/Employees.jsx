import { useEffect, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Edit2,
  Link2,
  Copy,
  UserCheck,
  UserX,
  Trash2,
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Modal, ConfirmDialog, EmptyState, LoadingState, PasswordInput, PakistaniPhoneInput } from '../components/UI';
import StatusBadge from '../components/StatusBadge';
import { COMPANY_ROLES, fmtDate, roleLabel } from '../utils';

export default function Employees() {
  const { user } = useAuth();
  const toast = useToast();

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'requester',
    additionalRoles: [],
    department: '',
    jobTitle: '',
    phone: '',
    invite: true,
    password: '',
  });
  const [saving, setSaving] = useState(false);

  // Invite link modal
  const [inviteModal, setInviteModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (roleFilter) qs.set('role', roleFilter);
      const [uRes, dRes] = await Promise.all([
        api.get(`/users?${qs.toString()}`),
        api.get('/departments?activeOnly=true'),
      ]);
      setEmployees(uRes.data || []);
      setDepartments(dRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [roleFilter]);

  const maxUsers = user?.company?.maxUsers || 10;
  const usedSeats = employees.length;

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      email: '',
      role: 'requester',
      additionalRoles: [],
      department: '',
      jobTitle: '',
      phone: '',
      invite: true,
      password: '',
    });
    setModalOpen(true);
  };

  const openEdit = (emp) => {
    setEditing(emp);
    setForm({
      name: emp.name || '',
      email: emp.email || '',
      role: emp.role || 'requester',
      additionalRoles: emp.additionalRoles || [],
      department: emp.department?._id || emp.department || '',
      jobTitle: emp.jobTitle || '',
      phone: emp.phone || '',
      invite: false,
      password: '',
    });
    setModalOpen(true);
  };

  const toggleExtraRole = (r) => {
    setForm((p) => {
      const exists = p.additionalRoles.includes(r);
      return {
        ...p,
        additionalRoles: exists ? p.additionalRoles.filter((x) => x !== r) : [...p.additionalRoles, r],
      };
    });
  };

  const saveEmployee = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const payload = {
          name: form.name,
          role: form.role,
          additionalRoles: form.additionalRoles.filter((r) => r !== form.role),
          department: form.department || null,
          jobTitle: form.jobTitle,
          phone: form.phone,
        };
        if (form.password.trim()) payload.password = form.password.trim();
        await api.patch(`/users/${editing._id}`, payload);
        toast.success('Employee updated');
        setModalOpen(false);
      } else {
        const { data } = await api.post('/users', {
          ...form,
          additionalRoles: form.additionalRoles.filter((r) => r !== form.role),
          department: form.department || null,
        });
        setModalOpen(false);
        if (data.setupToken) {
          const url = `${window.location.origin}/account/setup/${data.setupToken}`;
          setInviteModal({ name: data.name, email: data.email, url });
          toast.success('Employee invited — share the setup link securely');
        } else {
          toast.success('Employee account created');
        }
      }
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save employee');
    } finally {
      setSaving(false);
    }
  };

  const resendInvite = async (emp) => {
    try {
      const { data } = await api.post(`/users/${emp._id}/resend-invite`);
      const url = `${window.location.origin}/account/setup/${data.setupToken}`;
      setInviteModal({ name: emp.name, email: emp.email, url });
      toast.success('New setup link generated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate setup link');
    }
  };

  const toggleStatus = async (emp) => {
    try {
      await api.patch(`/users/${emp._id}/status`, { active: !emp.active });
      toast.success(`${emp.name} ${emp.active ? 'deactivated' : 'activated'}`);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/users/${deleteTarget._id}`);
      toast.success('Employee removed (historical records preserved)');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove employee');
    } finally {
      setDeleting(false);
    }
  };

  const copyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Setup link copied to clipboard');
    } catch {
      toast.error('Please select and copy the link manually');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Company Admin"
        title="Employees & Roles"
        subtitle="Provision accounts, assign procurement roles, and manage invitation links without public signup."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Invite / Add Employee
          </button>
        }
      />

      {/* Seat Meter + Search */}
      <div className="card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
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
              placeholder="Search name, email, or job title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>
          <select className="input sm:w-52" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All Roles</option>
            {COMPANY_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-3.5 py-2 text-xs">
          <span className="font-medium text-slate-600">Plan Seats</span>
          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full ${usedSeats >= maxUsers ? 'bg-rose-600' : 'bg-blue-600'}`}
              style={{ width: `${Math.min(100, (usedSeats / maxUsers) * 100)}%` }}
            />
          </div>
          <span className="font-bold text-slate-900 tabular-nums">
            {usedSeats} / {maxUsers}
          </span>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading employees..." />
      ) : employees.length === 0 ? (
        <div className="card">
          <EmptyState icon={Users} title="No employees found" description="Add your managers, finance staff, storekeepers, and requesters." />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Employee</th>
                  <th className="table-th">Roles</th>
                  <th className="table-th">Department</th>
                  <th className="table-th">Last Login</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => {
                  const isSelf = emp._id === user?.id;
                  return (
                    <tr key={emp._id} className="table-row">
                      <td className="table-td">
                        <div className="font-semibold text-slate-900">
                          {emp.name} {isSelf && <span className="ml-1 text-[10px] font-semibold uppercase text-blue-600">(You)</span>}
                        </div>
                        <div className="text-xs text-slate-500">{emp.email}</div>
                        {emp.jobTitle && <div className="text-[11px] text-slate-400">{emp.jobTitle}</div>}
                      </td>
                      <td className="table-td">
                        <div className="flex flex-wrap gap-1">
                          {(emp.roles || [emp.role]).map((r) => (
                            <span
                              key={r}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {roleLabel(r)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="table-td text-xs">{emp.department?.name || '—'}</td>
                      <td className="table-td text-xs text-slate-500">{emp.lastLoginAt ? fmtDate(emp.lastLoginAt) : 'Never'}</td>
                      <td className="table-td">
                        {emp.pendingSetup ? (
                          <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                            Invite Pending
                          </span>
                        ) : (
                          <StatusBadge status={emp.active ? 'active' : 'inactive'} />
                        )}
                      </td>
                      <td className="table-td">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" className="btn-ghost p-1.5" title="Edit" onClick={() => openEdit(emp)}>
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button type="button" className="btn-ghost p-1.5 text-blue-700" title="Generate Setup / Reset Link" onClick={() => resendInvite(emp)}>
                            <Link2 className="h-4 w-4" />
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                className={`btn-ghost p-1.5 ${emp.active ? 'text-amber-700' : 'text-emerald-700'}`}
                                title={emp.active ? 'Deactivate' : 'Activate'}
                                onClick={() => toggleStatus(emp)}
                              >
                                {emp.active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                              </button>
                              <button
                                type="button"
                                className="btn-ghost p-1.5 text-rose-600"
                                title="Remove employee"
                                onClick={() => setDeleteTarget(emp)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Employee' : 'Invite or Create Employee'}
        subtitle={editing ? editing.email : 'Invite mode generates a secure 7-day password setup link.'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={saveEmployee} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="employee-name" className="label">Full Name</label>
              <input id="employee-name" autoComplete="name" className="input" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
            </div>
            <div>
              <label htmlFor="employee-email" className="label">Work Email</label>
              <input
                type="email"
                id="employee-email"
                autoComplete="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                disabled={Boolean(editing)}
                required
              />
            </div>
            <div>
              <label htmlFor="employee-role" className="label">Primary Role</label>
              <select id="employee-role" className="input" value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}>
                {COMPANY_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="employee-department" className="label">Department</label>
              <select id="employee-department" className="input" value={form.department} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}>
                <option value="">Unassigned</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="employee-job-title" className="label">Job Title <span className="font-normal text-slate-500">(optional)</span></label>
              <input id="employee-job-title" autoComplete="organization-title" className="input" value={form.jobTitle} onChange={(e) => setForm((p) => ({ ...p, jobTitle: e.target.value }))} placeholder="e.g., Procurement Officer" />
            </div>
            <div>
              <label htmlFor="employee-phone" className="label">Phone <span className="font-normal text-slate-500">(optional)</span></label>
              <PakistaniPhoneInput id="employee-phone" value={form.phone} onChange={(phone) => setForm((p) => ({ ...p, phone }))} aria-describedby="employee-phone-help" />
              <p id="employee-phone-help" className="mt-1 text-xs text-slate-500">Pakistan country code is added automatically. Enter up to 10 digits.</p>
            </div>
          </div>

          <div>
            <label className="label">Additional Roles (Optional)</label>
            <div className="flex flex-wrap gap-2">
              {COMPANY_ROLES.filter((r) => r.value !== form.role).map((r) => {
                const active = form.additionalRoles.includes(r.value);
                return (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => toggleExtraRole(r.value)}
                    aria-pressed={active}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      active ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          {!editing && (
            <div className="rounded-lg bg-slate-50 p-3.5 space-y-3">
              <div className="flex flex-col gap-2 text-xs font-medium sm:flex-row sm:gap-4">
                <label className="flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 bg-white p-2.5 leading-relaxed">
                    <input
                    type="radio"
                    name="employee-access-method"
                    value="invite"
                    className="mt-0.5 accent-blue-600"
                    checked={form.invite}
                    onChange={() => setForm((p) => ({ ...p, invite: true, password: '' }))}
                  />
                  Send Set-Password Invite Link (Recommended)
                </label>
                <label className="flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 bg-white p-2.5 leading-relaxed">
                    <input
                    type="radio"
                    name="employee-access-method"
                    value="password"
                    className="mt-0.5 accent-blue-600"
                    checked={!form.invite}
                    onChange={() => setForm((p) => ({ ...p, invite: false }))}
                  />
                  Set Temporary Password
                </label>
              </div>
              {!form.invite && (
                <div>
                  <label htmlFor="employee-password" className="label">Temporary Password</label>
                  <PasswordInput
                    id="employee-password"
                    autoComplete="new-password"
                    className="input bg-white"
                    placeholder="At least 8 characters"
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    required
                  />
                  <p className="mt-1 text-xs text-slate-500">Use at least 8 characters. The employee can change it later.</p>
                </div>
              )}
            </div>
          )}

          {editing && (
            <div>
              <label htmlFor="employee-reset-password" className="label">Reset Password <span className="font-normal text-slate-500">(optional)</span></label>
              <PasswordInput
                id="employee-reset-password"
                autoComplete="new-password"
                className="input"
                placeholder="New password (min 8 chars)"
                minLength={8}
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              />
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary w-full sm:w-auto" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : form.invite ? 'Create Invite Link' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Setup Link Modal */}
      <Modal
        open={Boolean(inviteModal)}
        onClose={() => setInviteModal(null)}
        title="Secure Account Setup Link"
        subtitle={inviteModal ? `Share this link privately with ${inviteModal.name} (${inviteModal.email}).` : ''}
        maxWidth="max-w-lg"
      >
        {inviteModal && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              This one-time link expires in 7 days and allows the employee to set their own password and sign in immediately.
            </p>
            <div className="flex items-center gap-2">
              <input className="input font-mono text-xs" value={inviteModal.url} readOnly />
              <button type="button" className="btn-primary shrink-0" onClick={() => copyLink(inviteModal.url)}>
                <Copy className="h-4 w-4" />
                Copy
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Employee?"
        message={`Remove ${deleteTarget?.name || ''}? Their access will be revoked immediately, while historical requisitions, approvals, and audit records are preserved.`}
        danger
        confirmLabel="Remove Employee"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
