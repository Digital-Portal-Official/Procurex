# ProcureX – Ledger ProcureX (MERN)

Procurement management system: requisition → multi-level approval → PO → goods receipt (GRN) → invoice three-way match → spend reports.

## Stack
- **MongoDB** (Atlas free M0) · **Express** · **React** (Vite + Tailwind) · **Node.js**
- Auth: JWT + bcrypt · RBAC roles: `requester`, `approver`, `finance`

## Project structure
```
procurex/
├── server/   Express API (models, routes, services, middleware, seed.js)
└── client/   React app (pages, components, context)
```

## Run locally

### 1. Backend
```bash
cd server
cp .env.example .env        # fill MONGO_URI and JWT_SECRET
npm install
npm run seed                # creates demo users, vendors and requisitions
npm run dev                 # http://localhost:5000
```

### 2. Frontend
```bash
cd client
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

### Demo logins (password `Demo@123`)
| Role      | Email                      |
|-----------|----------------------------|
| Requester | requester@procurex.test    |
| Approver  | approver@procurex.test     |
| Finance   | finance@procurex.test      |

## Demo flow (for presentation)
1. **Requester** → create a requisition (new one for PKR 600k to show 3 approval levels).
2. **Approver** → Approvals page → approve level 1. Requisition moves to level 2.
3. **Finance** → approve level 2 (and level 3 if above PKR 500k).
4. **Finance** → Purchase Orders → create PO from the approved requisition, pick a vendor.
5. **Requester/Finance** → record GRN with received quantities.
6. **Finance** → enter vendor invoice. Change a price or qty to show a **mismatch** with issue list.
7. **Approver/Finance** → Reports → spend by vendor chart and match stats.

## Approval rules
| Total (PKR)      | Levels | Roles                     |
|------------------|--------|---------------------------|
| up to 50,000     | 1      | approver                  |
| up to 500,000    | 2      | approver → finance        |
| above 500,000    | 3      | approver → finance → finance |

## Three-way match rules
- Received quantity cannot exceed ordered quantity.
- Invoice lines must exist on the PO.
- Billed quantity cannot exceed received quantity.
- Billed unit price must equal PO unit price.

---

## Deploy (free tier)

### A. MongoDB Atlas
1. Create a free **M0** cluster.
2. Database Access → add a user with a password.
3. Network Access → add `0.0.0.0/0` (needed for Render).
4. Connect → Drivers → copy the connection string into `MONGO_URI` (replace `<password>`, add `/procurex` before `?`).

### B. Backend on Render
1. Push the repo to GitHub.
2. Render → New → **Web Service** → connect the repo.
3. Settings:
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `node server.js`
4. Environment variables:
   - `MONGO_URI` = your Atlas string
   - `JWT_SECRET` = any long random string
   - `CLIENT_URL` = your Vercel URL (add after step C, e.g. `https://procurex.vercel.app`)
5. After deploy, open `https://YOUR-API.onrender.com/api/health` → should show `{"ok":true}`.
6. Seed the cloud DB once: in Render Shell run `npm run seed`, or run `MONGO_URI=... npm run seed` from your machine inside `server/`.

> Render free tier sleeps after inactivity. Open the health URL a minute before your demo.

### C. Frontend on Vercel
1. Vercel → New Project → import the repo.
2. Settings:
   - Root Directory: `client`
   - Framework: Vite
3. Environment variable: `VITE_API_URL` = `https://YOUR-API.onrender.com/api`
4. Deploy. Copy the URL and set it as `CLIENT_URL` on Render, then redeploy Render.

### Checklist before submission
- [ ] `/api/health` returns ok on Render
- [ ] Login works for all three roles on the live site
- [ ] Seed data is present in Atlas
- [ ] Full demo flow runs once end to end
- [ ] Screenshots / live link + GitHub link submitted
