# FreelanceHub

A freelancing platform where employers post IT projects, freelancers bid, and the employer's payment is held in **escrow** until the work is delivered and approved. This way a freelancer never ends up unpaid after finishing the work. Each contract has a real-time chat, disputes are decided by an admin, and payments run on Stripe Connect.

- Product spec: [docs/spec.md](docs/spec.md)
- Technical decisions: [docs/decisions.md](docs/decisions.md)
- Current status and next steps: [docs/handover.md](docs/handover.md)

## Tech stack

React + Vite + Tailwind CSS + shadcn/ui · Redux Toolkit (RTK Query + axios) · Node.js + Express · TypeScript · Prisma 6 · PostgreSQL · Stripe Connect · Socket.IO · Jest + Playwright

## Project structure

```
backend/    Express REST API (routes -> controllers -> services), Prisma schema, Jest tests
frontend/   React app (pages, components, hooks, api clients)
docs/       Spec, decisions, handover, flow
```

## Getting started

### Prerequisites

- Node.js 22+
- PostgreSQL running locally (port 5432)
- A free [Cloudinary](https://cloudinary.com) account (profile photos and job images)
- A [Stripe](https://stripe.com) account with Connect turned on (use its sandbox / test keys for local development), and the [Stripe CLI](https://docs.stripe.com/cli/install)

### 1. Create the database

In pgAdmin, create an empty database named `freelancehub`.

### 2. Backend

```bash
cd backend
npm install                # also generates the Prisma client
cp .env.example .env       # then fill it in (see below)
npx prisma migrate dev     # create the tables
npm run db:seed            # add test users and jobs (see below)
npm run dev                # http://localhost:4000
```

The backend refuses to start until `backend/.env` has:

- `DATABASE_URL` (your Postgres password) and `JWT_SECRET` (at least 32 characters).
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (Cloudinary → Settings → API Keys).
- `STRIPE_SECRET_KEY`: a **test** key (`sk_test_...`, Stripe Dashboard → Developers → API keys). Live keys are refused until live payments are switched on (D-004).
- `STRIPE_WEBHOOK_SECRET`: the `whsec_...` that `stripe listen` prints (step 4).
- Optional: `FRONTEND_URL` (default `http://localhost:5173`) and `PLATFORM_FEE_PERCENT` (the freelancer's fee, default `10`).

### 3. Frontend (in a second terminal)

```bash
cd frontend
npm install
npm run dev                # http://localhost:5173
```

Open http://localhost:5173 to see the landing page. Create an account to reach the dashboard.

To pay into escrow, the browser needs Stripe's **publishable** key. Create `frontend/.env.local` with `VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...` (Stripe Dashboard → Developers → API keys, the same sandbox as `STRIPE_SECRET_KEY`), then restart `npm run dev`. Only test keys work for now (D-004), and the app then shows a "Test environment" badge (D-022). Without the key, the contract page says payments are unavailable and the browser console says which key is missing.

### 4. Stripe events (in a third terminal)

Stripe tells the backend about changes (a freelancer finished Stripe onboarding, an employer's escrow payment succeeded) through a webhook. Locally, the Stripe CLI forwards these events:

```bash
stripe listen --events "account.updated,checkout.session.completed,checkout.session.async_payment_succeeded" --forward-to localhost:4000/api/stripe/webhook
```

Keep the quotes around the events list: in PowerShell a bare `a,b,c` is a list, so the CLI gets one wrong event name ("isn't a valid event" warning) and forwards nothing.

Put the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET`, then restart the backend (it reads `.env` only at start). If the CLI answers "Permission denied", it is logged in to a different Stripe account: set `STRIPE_API_KEY` to your `sk_test_...` key in that terminal and run it again.

### Test users

`npm run db:seed` creates these accounts (password for all: `Password123!`):

| Role       | Email                                                    | Notes                                   |
| ---------- | -------------------------------------------------------- | --------------------------------------- |
| Employer   | `employer@`, `employer2@`, `employer3@freelancehub.test` | 17 jobs between them                    |
| Freelancer | `freelancer@freelancehub.test`                           | Complete profile. Connect Stripe to bid |
| Freelancer | `freelancer2@freelancehub.test`                          | Complete profile, no Stripe: can't bid  |
| Admin      | `admin@freelancehub.test`                                | Overview, disputes, users, contracts    |

A seed can't connect Stripe. To bid, log in as a freelancer, open **Payouts → Connect Stripe**, and use Stripe's test values (listed in [docs/handover.md](docs/handover.md), Slice 4). To pay into escrow, use the test card `4242 4242 4242 4242` with any future date and any CVC (more test cards in the handover, Slice 5).

## Scripts

| Where    | Command                  | What it does                                 |
| -------- | ------------------------ | -------------------------------------------- |
| backend  | `npm run dev`            | Start the API and restart it on file changes |
| backend  | `npm test`               | Run Jest tests                               |
| backend  | `npm run build`          | Type-check and compile to `dist/`            |
| backend  | `npm run prisma:migrate` | Apply schema changes to the database         |
| backend  | `npm run prisma:studio`  | Browse the database in the browser           |
| frontend | `npm run dev`            | Start the React dev server                   |
| frontend | `npm run build`          | Type-check and build for production          |
| frontend | `npm run lint`           | Lint with oxlint                             |
| both     | `npm run format`         | Format code with Prettier                    |

## API

All paths start with `/api`. Every route except health, signup, login and the Stripe webhook needs the header `Authorization: Bearer <token>`. Who may call what (role, owner) is listed per slice in [docs/handover.md](docs/handover.md).

| Feature        | Endpoints                                                                                                                                                                                                                                                                                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health         | `GET /health` → `200 {"status":"ok","database":"ok"}` or `503` when the database is down                                                                                                                                                                                                                                                                                     |
| Auth + profile | `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/me/freelancer-profile`, `PUT /auth/me/employer-profile`                                                                                                                                                                                                                                                  |
| Image uploads  | `POST /uploads/avatar-signature`, `POST /uploads/job-image-signature` (a Cloudinary signature; the browser uploads the file itself)                                                                                                                                                                                                                                          |
| Jobs           | `GET /jobs?search=&category=&page=`, `GET /jobs/mine?status=`, `POST /jobs`, `GET /jobs/:id`, `PUT /jobs/:id`, `DELETE /jobs/:id`                                                                                                                                                                                                                                            |
| Bids           | `POST /bids`, `GET /bids/mine?status=`, `GET /bids?jobId=`, `GET /bids/bidders/:id`, `PATCH /bids/:id/withdraw`                                                                                                                                                                                                                                                              |
| Contracts      | `POST /contracts` (hire: `{ bidId }`), `GET /contracts?status=`, `GET /contracts/dashboard` (your dashboard numbers), `GET /contracts/:id`, `POST /contracts/:id/checkout`, `POST /contracts/:id/refresh-payment`, `POST /contracts/:id/deliver` (`{ message? }`), `POST /contracts/:id/approve`, `POST /contracts/:id/cancel`, `POST /contracts/:id/dispute` (`{ reason }`) |
| Stripe         | `POST /stripe/onboarding-link`, `POST /stripe/refresh-status`, `GET /stripe/payouts`, `POST /stripe/webhook` (called by Stripe, checked by its signature)                                                                                                                                                                                                                    |
| Chat           | `GET /messages?contractId=` (an admin may read a disputed contract's chat), `POST /messages` (`{ contractId, text }`), `GET /messages/conversations`, `POST /messages/read` (`{ contractId }`)                                                                                                                                                                               |
| Admin          | Admins only: `GET /admin/overview`, `GET /admin/disputes?status=`, `GET /admin/disputes/:id`, `POST /admin/disputes/:id/decide` (`{ outcome: "RELEASE" \| "REFUND", note? }`), `GET /admin/users?search=&role=&page=`, `POST /admin/users/:id/suspend`, `POST /admin/users/:id/unsuspend`, `GET /admin/contracts?status=&page=`                                              |
| Chat doorbell  | Socket.IO at `/socket.io` (the token goes in the handshake's `auth.token`). The server sends `message:new { contractId }`, never message text (D-019)                                                                                                                                                                                                                        |
