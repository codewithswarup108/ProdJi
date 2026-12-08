# ProdJi · S&H Industries

**Production. Simplified. Intelligent.** ProdJi is a real-time operations workspace for the fictional **S&H Industries Automotive Pvt. Ltd.** Pune vehicle plant. The demo follows automotive material from supplier purchase order, through carrier transit and plant gate check-in, into the stock ledger, then connects it to production and vehicle builds.

**Chosen vertical:** automotive smart manufacturing and material-flow coordination. The problem, persona, approach, assumptions, and in-app evidence are mapped in [PROBLEM_STATEMENT.md](PROBLEM_STATEMENT.md).

## Run the plant demo

Requirements: Node.js 20.6+ and npm.

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`. The API and Socket.IO server listen on port `4000`; health check: `GET /api/health`. The sign-in page offers five representative plant roles and a read-only Guest walkthrough. `npm run seed` restores the S&H seed records; `npm test` (or `npm run verify:demo`) starts a temporary local API, checks role permissions, inbound handoffs, real-time notifications, stock receipt, and production verification, then resets the seed data at the end.

## Inbound material flow

1. Supply chain creates a PO with a part, quantity, supplier, carrier, lot, ETA, and production destination.
2. The PO moves through **PO placed → In transit → At plant gate → Received & stocked**. Supply chain or plant administration records dispatch; the stores supervisor records gate check-in.
3. Gate check-in saves the shipment state and a persistent notification before broadcasting `notification:created` and `inbound:arrived` to connected plant users. Dashboards refresh over authenticated Socket.IO.
4. Stores confirms the physical quantity. In one persisted state update, ProdJi closes the shipment, increases on-hand stock, adds an inventory receipt transaction and audit entry, and saves a notification with the new stock total.
5. The app broadcasts `material:received` and the saved notification. Plant managers see it immediately and can trace the receipt back to its PO and lot.

The demo models the gate check-in as an authenticated operator action. It does not pretend to know a truck's GPS position or connect to a carrier tracking service. The handoff guide can open Google Maps to the Pune region for context; the demo has no verified plant pin. A carrier webhook, yard-management system, RFID gate, or telematics feed can call the same transition API when that integration is supplied.

## Context-aware operations assistant

The overview evaluates the current user's role and visible plant data before choosing one next action. It prioritizes the user's assigned work, unreviewed production, gate arrivals, and low stock according to role permissions. The recommendation explains the supporting quantities and routes the user to the relevant workflow. These transparent business rules work without sending employee or plant records to a third-party AI service.

## Automotive workspace

- Departments: Press Shop, Body Shop, Paint Shop, Powertrain, Final Assembly, Quality & Testing, and Supply Chain & Stores.
- Fictional S&H vehicle programs: Aster EV, Summit, and Trail.
- Seeded supplier POs, inbound truck/yard details, part codes, lots, dock locations, line-side minimums, stock receipts, and plant roles.
- Five representative workspace roles plus a read-only guest account; the backend still enforces the four operating role levels.
- Vehicle build sequence, shift production, inventory ledger, live arrival alerts, and rule-based plant signals.

## Architecture

```text
React + TypeScript + Vite
  ├── plant overview, inbound journey, stock ledger, vehicle sequence
  ├── REST client + authenticated Socket.IO client
  └── Express API + role/department authorization
        ├── receipt/stock/notification state changes
        └── local JSON demo store (server/data/demo.json)
```

MongoDB has not been connected yet. The local JSON adapter provides durable, atomic writes for a single-instance demonstration and is not a multi-process production store. When credentials are ready, replace `server/store.js` with Mongoose repositories and transaction-backed organization-scoped models. The local demo uses role selection instead of password authentication. Production mode requires a 32-character `JWT_SECRET` and explicit `CLIENT_ORIGIN`; demo role login is disabled unless `ALLOW_DEMO_AUTH=true` is deliberately enabled for a controlled presentation. Configure real authentication before making the app a public employee portal.

## Google Maps handoff

The handoff guide links to a Google Maps URL search for Pune. This uses Google's cross-platform Maps URL feature without an API key; it is a regional reference only and does not provide a verified factory pin, route calculation inside ProdJi, or truck GPS. See [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started).

## Submission size

The supplied development prompt does not state a numeric repository-size cap. It requires excluding `node_modules`, build caches, secrets, duplicate files, and unnecessary large files. These are ignored by `.gitignore`; the local JSON runtime data is also ignored and can be recreated with `npm run seed`.

## Core endpoints

| Method | Endpoint | Access | Effect |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Health check |
| GET | `/api/auth/demo-users` | Public demo | Demo identities |
| POST | `/api/auth/login` | Public demo | Issue signed demo token |
| GET | `/api/bootstrap` | Signed in | Role-scoped plant view |
| POST | `/api/inbound` | Supply chain manager/admin | Create supplier PO |
| POST | `/api/inbound/:id/advance` | Stores supervisor/supply chain manager/admin | Dispatch or check in at gate |
| POST | `/api/inbound/:id/receive` | Stores supervisor/supply chain manager/admin | Record receipt, update stock, ledger, notification and audit |
| POST | `/api/production/updates` | Worker | Submit production quantity |
| POST | `/api/production/updates/:id/review` | Department supervisor/manager/admin | Verify or reject production |
| POST | `/api/tasks` | Supervisor/manager/admin | Create and assign a production work order |
| POST | `/api/demo/reset` | Admin | Restore S&H demo records |

## Deployment readiness

Vercel serves the Vite build from `dist` and routes `/api/*` to the Express function in `api/[...path].js`. Add `JWT_SECRET` (at least 32 random characters) in the Vercel project's Environment Variables, then redeploy. Vercel enables the public role picker for this fictional demo; other production deployments require `ALLOW_DEMO_AUTH=true` to enable it. `CLIENT_ORIGIN` is optional for this same-origin deployment; set it only if you host the UI on a separate domain. The function uses `/tmp` for its demo JSON store, which is temporary and can reset between serverless instances. The deployed demo refreshes workspace state every 10 seconds; local development retains Socket.IO updates. This deployment is for presentation with fictional seed data, not persistent factory operations. MongoDB is intentionally not required.
