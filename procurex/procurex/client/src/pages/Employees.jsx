import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

const ROLES = ['requester', 'approver', 'finance'];
const blank = { name: '', email: '', password: '', role: 'requester' };

export default function Employees() {
  const { user: me } = useAuth();
  const [list, setList] = useState([]);
  const [form, setForm] = useState(blank);
  const [newPass, setNewPass] = useState({});
  const [msg, setMsg] = useState({ type: '', text: '' });

  const load = () => api.get('/users').then((r) => setList(r.data));
  useEffect(() => {
    load();
  }, []);

  const ok = (text) => setMsg({ type: 'ok', text });
  const fail = (err) => setMsg({ type: 'err', text: err.response?.data?.message || 'Something went wrong' });

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', form);
      setForm(blank);
      ok('Employee added');
      load();
    } catch (err) {
      fail(err);
    }
  };

  const changeRole = async (id, role) => {
    try {
      await api.patch(`/users/${id}`, { role });
      ok('Role updated');
      load();
    } catch (err) {
      fail(err);
    }
  };

  const resetPassword = async (id) => {
    try {
      await api.patch(`/users/${id}`, { password: newPass[id] });
      setNewPass({ ...newPass, [id]: '' });
      ok('Password updated');
    } catch (err) {
      fail(err);
    }
  };

  const toggleActive = async (u) => {
    try {
      await api.patch(`/users/${u._id}/status`, { active: !u.active });
      ok(u.active ? 'Employee deactivated' : 'Employee activated');
      load();
    } catch (err) {
      fail(err);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Employees</h1>
        <p className="text-sm text-slate-500">Add staff, change roles, reset passwords, activate or deactivate accounts</p>
      </div>

      {msg.text && (
        <div className={`rounded-lg px-4 py-2 text-sm ${msg.type === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
          {msg.text}
        </div>
      )}

      <form onSubmit={create} className="card grid gap-4 p-6 md:grid-cols-5">
        <input className="input" placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input className="input" type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input className="input" type="password" placeholder="Password (min 6)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <button className="btn-primary">Add employee</button>
      </form>

      <div className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3">Name</th>
              <th className="px-6 py-3">Email</th>
              <th className="px-6 py-3">Role</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3">New password</th>
              <th className="px-6 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => {
              const isMe = u._id === me.id;
              return (
                <tr key={u._id} className="border-t border-slate-100">
                  <td className="px-6 py-4 font-medium">{u.name} {isMe && <span className="text-xs text-indigo-600">(you)</span>}</td>
                  <td className="px-6 py-4">{u.email}</td>
                  <td className="px-6 py-4">
                    <select className="input w-36" value={u.role} disabled={isMe} onChange={(e) => changeRole(u._id, e.target.value)}>
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${u.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                      {u.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex gap-2">
                      <input
                        className="input w-40"
                        type="password"
                        placeholder="New password"
                        value={newPass[u._id] || ''}
                        onChange={(e) => setNewPass({ ...newPass, [u._id]: e.target.value })}
                      />
                      <button
                        className="btn-ghost"
                        disabled={!newPass[u._id] || newPass[u._id].length < 6}
                        onClick={() => resetPassword(u._id)}
                      >
                        Save
                      </button>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <button
                      className={`rounded-lg px-3 py-2 text-sm font-medium ${u.active ? 'text-rose-600 hover:bg-rose-50' : 'text-emerald-700 hover:bg-emerald-50'} disabled:opacity-40`}
                      disabled={isMe}
                      onClick={() => toggleActive(u)}
                    >
                      {u.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}