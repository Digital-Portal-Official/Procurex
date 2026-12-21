import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const links = [
  { to: '/requisitions', label: 'Requisitions', roles: ['requester', 'approver', 'finance'] },
  { to: '/approvals', label: 'Approvals', roles: ['approver', 'finance'] },
  { to: '/purchase-orders', label: 'Purchase Orders', roles: ['requester', 'approver', 'finance'] },
  { to: '/vendors', label: 'Vendors', roles: ['finance'] },
  { to: '/employees', label: 'Employees', roles: ['approver'] },
  { to: '/reports', label: 'Reports', roles: ['approver', 'finance'] },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-64 flex-col bg-slate-900 p-6 text-slate-100">
        <div className="text-2xl font-bold tracking-tight">ProcureX</div>
        <div className="mb-8 text-xs text-slate-400">Procurement Suite</div>

        <nav className="flex flex-col gap-1">
          {links
            .filter((l) => l.roles.includes(user.role))
            .map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
        </nav>

        <div className="mt-auto">
          <div className="text-sm font-medium">{user.name}</div>
          <div className="mb-3 text-xs capitalize text-slate-400">{user.role}</div>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="text-sm text-slate-300 hover:text-white"
          >
            Logout
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-x-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
