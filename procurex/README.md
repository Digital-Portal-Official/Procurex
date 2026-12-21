# Ledger ProcureX — Multi-Tenant Procurement SaaS (MERN)

Cloud-based, multi-tenant procurement management platform with Super Admin subscription & license control, isolated company workspaces, invitation-based onboarding, configurable multi-level approvals, vendor quotations (RFQ), purchase orders, goods receipt notes (GRN), automated 3-way invoice matching, manual payment tracking, audit logs, and spend analytics.

## Tech Stack
- **Database:** MongoDB (Atlas or local replica set/standalone)
- **Backend:** Node.js, Express, Mongoose, JWT, bcryptjs, Helmet, express-rate-limit, Socket.IO
- **Frontend:** React 18, Vite 5, React Router 6, Tailwind CSS, Lucide Icons, Recharts, Axios

## Architecture & Roles

### Level 1 — Platform Control Plane
- **`super_admin`** — Manages client companies, subscription plans, manual payment verification & renewals, license ON/OFF toggles (data is never deleted when suspended), global platform settings, and platform-wide audit logs.

### Level 2 — Isolated Tenant Workspaces (`companyId` scoped)
No public signup is exposed for restricted roles. The Super Admin invites the initial **Company Admin**, and the Company Admin invites/creates staff accounts via secure 7-day set-password links (or temporary passwords):
- **`company_admin`** — Employees & roles, departments, approval policies, procurement rules, billing history.
- **`requester`** — Creates requisitions and tracks their own requests/POs.
- **`approver`** — Reviews, approves, rejects (with mandatory reason), or escalates assigned requisitions.
- **`procurement_officer`** — Manages vendors, catalogs, RFQs/quotations, winning vendor selection, and Purchase Orders.
- **`storekeeper`** — Records incoming deliveries (GRNs) with received, damaged, missing, and accepted quantities.
- **`finance_manager`** — Verifies vendor invoices via 3-way matching, resolves discrepancies, verifies invoices for payment, and records vendor payments.

## Core Modules & Pages

### Company Workspace
- `/dashboard` — Role-scoped KPIs, monthly spend chart, recent activity, recent requisitions
- `/requisitions` — Requisition creation (server-priced from catalog), status tracking, resubmission
- `/approvals` — Multi-level approval queue & history with self-approval prevention and escalation
- `/quotations` — Vendor RFQs, bid comparison, winning vendor selection with justification
- `/purchase-orders` & `/purchase-orders/:id` — Atomic PO creation, printable PO sheet, status workflow
- `/grns` — Goods receipt notes with received/damaged/missing tracking & discrepancy alerts
- `/invoices` — Automated 3-way matching (PO vs GRN vs Invoice), hold-on-mismatch, discrepancy resolution, verification & payment ledger
- `/vendors` & `/products` — Supplier directory and product catalog
- `/employees` & `/departments` — Seat-limited staff provisioning, invite links, multi-role assignment, departments
- `/reports` — Date-filtered analytics, vendor/department spend tables, payment breakdown chart, CSV export
- `/activity` & `/audit` — Live workspace activity feed and immutable audit trail
- `/settings` — Company profile, tax & 3-way match rules, configurable approval policies, read-only subscription history

### Super Admin Console
- `/admin` — Platform KPIs, 7-day expiring license alerts, verified revenue chart, system health
- `/admin/companies` — Tenant onboarding, invite links, edit/suspend/reactivate toggles, renewal & payment verification
- `/admin/plans` — Monthly/yearly subscription plan definitions & seat limits
- `/admin/payments` — Global verified SaaS payment ledger
- `/admin/settings` — Support contact details, default trial length, renewal billing instructions

## Run Locally

### 1. Backend
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Required / optional environment variables in `server/.env`:
- `MONGO_URI` — MongoDB connection string
- `JWT_SECRET` — Strong random secret
- `CLIENT_URL` — Comma-separated allowed frontend origin(s), e.g. `http://localhost:5173`
- `PORT` — API port (default `5000`)
- `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` (min 8 chars), `SUPER_ADMIN_NAME` — Optional bootstrap for the initial Super Admin account on startup (no hardcoded credentials)

### 2. Frontend
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Set `VITE_API_URL` in `client/.env` (e.g. `http://localhost:5000/api`).

> Demo/fixture seeding (`npm run seed`) is intentionally disabled so operational databases are never polluted with dummy data.

## End-to-End Flow
1. Bootstrap `super_admin` via environment variables and sign in at `/login`.
2. Create a subscription plan or use the default Starter plan.
3. On `/admin/companies`, onboard a client company and share the generated setup link with its primary **Company Admin**.
4. Company Admin sets their password at `/account/setup/:token`, configures departments, approval policies, and invites staff (Requester, Approver, Procurement Officer, Storekeeper, Finance Manager).
5. Run the procurement lifecycle: Requisition → Multi-level Approval → Quotation (RFQ) → Purchase Order → Goods Receipt (GRN) → Invoice 3-Way Match → Verification & Payment Recording → Reports & Audit Trail.
6. When a company's monthly license expires or is toggled OFF by Super Admin, protected API calls are blocked until payment is verified and renewed (all company data remains preserved).

## Verification Checks
- Backend syntax check: every `.js` file under `server/` (excluding `node_modules`) passes `node --check`.
- Frontend production build: `npm run build` in `client/` completes cleanly with route-level code splitting.
