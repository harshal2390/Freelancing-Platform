# FreelanceHub

**A freelancing marketplace with escrow payments: the employer pays up front, the platform holds the money, and the freelancer is paid when the work is approved.**

[![Live](https://img.shields.io/badge/live-freelancing--platform--bay.vercel.app-10b981)](https://freelancing-platform-bay.vercel.app)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js_22-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe_Connect-635BFF?logo=stripe&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Live:** https://freelancing-platform-bay.vercel.app

> The live site runs on Stripe **test mode**: no real money moves. Pay with the test card `4242 4242 4242 4242`, any future date and any CVC.

## Table of contents

- [About](#about)
- [Features](#features)
- [How escrow works](#how-escrow-works)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Running tests](#running-tests)
- [Available scripts](#available-scripts)
- [API reference](#api-reference)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [License](#license)

## About

Freelancers often finish a project and then get paid only partly, or not at all. FreelanceHub fixes this with **escrow**: when an employer hires a freelancer, the full price is paid into escrow before work starts. The money is released to the freelancer when the employer approves the delivery, or automatically 7 days after delivery. If the project fails, the employer is refunded, and an admin decides disputes.

## Features

**Employers**

- Post, edit and delete jobs with a cover image, and browse and search jobs
- Review bids and bidders' profiles, then hire one freelancer
- Fund escrow with Stripe's Payment Element, without leaving the page
- Approve the delivery (releases the payment) or open a dispute

**Freelancers**

- Build a profile (photo, bio, skills, portfolio links) and connect Stripe to receive payouts
- Bid on jobs with a live fee preview, and withdraw pending bids
- Deliver the work, see payouts, and cancel a funded contract (full refund to the employer)

**Both sides**

- Real-time chat inside every contract, and a Messages inbox with unread counts
- A dashboard with live numbers and the next steps that need attention
- Light and dark mode

**Admins**

- Overview of users, contracts and money (in escrow, paid out, refunded, fees)
- Dispute queue: read the case and the chat, then release to the freelancer or refund the employer
- Search users, suspend and unsuspend them, and list every contract with its Stripe payments

**Built for safe money handling**

- Every Stripe webhook is verified by its signature and processed once only
- Transfers and refunds use idempotency keys, and every money move first wins a database claim, so money never moves twice
- Contract status changes go through one table of allowed transitions
- A scheduled check runs every minute for auto-releases and retries failed payouts and refunds

## How escrow works

```
AWAITING_FUNDING ──pay──▶ ACTIVE ──deliver──▶ DELIVERED ──approve / 7 days──▶ COMPLETED
       │                    │                     │
       │ cancel             │ freelancer cancels  │ freelancer cancels
       ▼ (no money)         ▼ (full refund)       ▼ (full refund)
   CANCELLED            CANCELLED             CANCELLED
                            │                     │
                            └──── dispute ────────┴──▶ DISPUTED ──admin──▶ COMPLETED or CANCELLED
```

1. The employer hires a freelancer from the bids, and a contract is created.
2. The employer pays the full price. The money is held in the platform's Stripe balance.
3. The freelancer delivers the work.
4. The employer approves, or nothing happens for 7 days. Stripe transfers the price minus a 10% platform fee to the freelancer's connected account.

The employer pays no fee. A refund always returns the full price.

## Tech stack

| Layer    | Technologies                                                                                             |
| -------- | -------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4, shadcn/ui, Redux Toolkit + RTK Query, axios, react-hook-form |
| Backend  | Node.js 22, Express 5, TypeScript, zod, JWT (jsonwebtoken + bcryptjs), node-cron                         |
| Database | PostgreSQL with Prisma 6                                                                                 |
| Payments | Stripe Connect (separate charges and transfers), Stripe Payment Element                                  |
| Realtime | Socket.IO (chat)                                                                                         |
| Images   | Cloudinary (signed uploads from the browser)                                                             |
| Testing  | Jest + Supertest                                                                                         |
| Hosting  | Vercel (frontend), Render (backend), Neon (PostgreSQL)                                                   |

## Architecture

```
                    ┌────────────────────────┐
  Browser ─────────▶│ Vercel: React app      │
     │              └────────────────────────┘
     │  REST /api + Socket.IO
     ▼
┌──────────────────────────────────────────┐        ┌──────────────────────┐
│ Render: Express API                      │───────▶│ Neon: PostgreSQL     │
│ route → controller → service             │        └──────────────────────┘
│ Socket.IO (chat) · cron (escrow checks)  │
└──────────────────────────────────────────┘
     ▲              │
     │ webhooks     │ charges, transfers, refunds
     │              ▼
┌──────────────────────────────────────────┐        ┌──────────────────────┐
│ Stripe Connect                           │        │ Cloudinary (images)  │
└──────────────────────────────────────────┘        └──────────────────────┘
```

- Card details go from Stripe's form straight to Stripe: the app never sees them.
- Chat messages are sent and read over REST. The socket only tells the other side "this chat has a new message".
- Images are uploaded from the browser straight to Cloudinary with a signature from the backend.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 22 or newer
- [PostgreSQL](https://www.postgresql.org) running locally
- A free [Cloudinary](https://cloudinary.com) account
- A [Stripe](https://stripe.com) account with Connect turned on (use a sandbox), and the [Stripe CLI](https://docs.stripe.com/cli/install)

### 1. Clone and install

```bash
git clone https://github.com/harshal2390/Freelancing-Platform.git
cd Freelancing-Platform
cd backend && npm install      # also generates the Prisma client
cd ../frontend && npm install
```

### 2. Configure environment variables

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

**Backend** (`backend/.env`). The server refuses to start while a required value is missing.

| Variable                                                               | Required | Description                                                                                     |
| ---------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                         | Yes      | PostgreSQL connection string, e.g. `postgresql://postgres:PASSWORD@localhost:5432/freelancehub` |
| `JWT_SECRET`                                                           | Yes      | At least 32 random characters                                                                   |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Yes      | Cloudinary → Settings → API Keys                                                                |
| `STRIPE_SECRET_KEY`                                                    | Yes      | A test key (`sk_test_…`). Live keys are refused                                                 |
| `STRIPE_WEBHOOK_SECRET`                                                | Yes      | The `whsec_…` printed by `stripe listen` (step 4)                                               |
| `STRIPE_CONNECT_WEBHOOK_SECRET`                                        | No       | Production only: the secret of the second webhook endpoint ([Deployment](#deployment))          |
| `FRONTEND_URL`                                                         | No       | The frontend's address, for Stripe redirects and CORS. Default `http://localhost:5173`          |
| `PLATFORM_FEE_PERCENT`                                                 | No       | The freelancer's fee in percent. Default `10`                                                   |
| `JWT_EXPIRES_IN`                                                       | No       | Login lifetime. Default `1d`                                                                    |
| `AUTO_RELEASE_MINUTES`                                                 | No       | Minutes after delivery before the payment is released. Default `10080` (7 days)                 |

**Frontend** (`frontend/.env.local`)

| Variable                      | Required     | Description                                                     |
| ----------------------------- | ------------ | --------------------------------------------------------------- |
| `VITE_STRIPE_PUBLISHABLE_KEY` | For payments | A test key (`pk_test_…`) from the same Stripe sandbox           |
| `VITE_API_BASE_URL`           | No           | Default `/api` (Vite forwards it to the backend in development) |
| `VITE_SOCKET_URL`             | No           | Empty in development (same address as the page)                 |

### 3. Set up the database

Create an empty database named `freelancehub`, then:

```bash
cd backend
npx prisma migrate dev     # create the tables
npm run db:seed            # sample users and jobs (local only)
```

### 4. Run the app

Use three terminals:

```bash
# 1. Backend: http://localhost:4000
cd backend && npm run dev

# 2. Frontend: http://localhost:5173
cd frontend && npm run dev

# 3. Forward Stripe events to the backend
stripe listen --events "account.updated,checkout.session.completed,checkout.session.async_payment_succeeded" --forward-to localhost:4000/api/stripe/webhook
```

Put the `whsec_…` that `stripe listen` prints into `STRIPE_WEBHOOK_SECRET` and restart the backend.

> **PowerShell:** keep the quotes around the events list, or the CLI forwards nothing. If the CLI answers "Permission denied", it is logged in to another Stripe account: set `$env:STRIPE_API_KEY` to your `sk_test_…` key in that terminal.

### Sample accounts (local seed)

`npm run db:seed` creates these accounts, all with the password `Password123!`. Never run the seed on a shared or production database.

| Role       | Email                                                    | Notes                                   |
| ---------- | -------------------------------------------------------- | --------------------------------------- |
| Employer   | `employer@`, `employer2@`, `employer3@freelancehub.test` | 17 jobs between them                    |
| Freelancer | `freelancer@freelancehub.test`                           | Complete profile; connect Stripe to bid |
| Freelancer | `freelancer2@freelancehub.test`                          | Complete profile, no Stripe: can't bid  |
| Admin      | `admin@freelancehub.test`                                | Overview, disputes, users, contracts    |

### Stripe test data

| What                    | Test value                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card that succeeds      | `4242 4242 4242 4242` (any future date, any CVC, any ZIP)                                                                                                         |
| Money available at once | `4000 0000 0000 0077` (lets payouts work right away)                                                                                                              |
| Declined card           | `4000 0000 0000 0002`                                                                                                                                             |
| 3-D Secure              | `4000 0025 0000 3155`                                                                                                                                             |
| Connect onboarding      | Phone `000 000 0000`, code `000000`, SSN `0000` / `000000000`, birth date `01/01/1901`, address `address_full_match`, routing `110000000`, account `000123456789` |

## Running tests

```bash
cd backend
npm test             # Jest + Supertest (Prisma and Stripe are mocked)
npm run typecheck
```

```bash
cd frontend
npm run lint         # oxlint
npm run build        # type-check and production build
```

## Available scripts

| Folder   | Command                   | Description                                |
| -------- | ------------------------- | ------------------------------------------ |
| backend  | `npm run dev`             | Start the API with reload on change        |
| backend  | `npm start`               | Start the compiled API (production)        |
| backend  | `npm run build`           | Compile TypeScript to `dist/`              |
| backend  | `npm test`                | Run the test suite                         |
| backend  | `npm run prisma:migrate`  | Create and apply a migration (development) |
| backend  | `npm run prisma:studio`   | Browse the database                        |
| backend  | `npm run db:seed`         | Add sample users and jobs (local only)     |
| backend  | `npm run db:create-admin` | Create an admin on a real database         |
| frontend | `npm run dev`             | Start the Vite dev server                  |
| frontend | `npm run build`           | Type-check and build for production        |
| frontend | `npm run lint`            | Lint with oxlint                           |
| both     | `npm run format`          | Format with Prettier                       |

## API reference

Base path: `/api`. Every route except health, signup, login and the Stripe webhook needs `Authorization: Bearer <token>`.

| Area      | Endpoints                                                                                                                                                                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health    | `GET /health`                                                                                                                                                                                                                                                                           |
| Auth      | `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/me/freelancer-profile`, `PUT /auth/me/employer-profile`                                                                                                                                                             |
| Uploads   | `POST /uploads/avatar-signature`, `POST /uploads/job-image-signature`                                                                                                                                                                                                                   |
| Jobs      | `GET /jobs`, `GET /jobs/mine`, `POST /jobs`, `GET /jobs/:id`, `PUT /jobs/:id`, `DELETE /jobs/:id`                                                                                                                                                                                       |
| Bids      | `POST /bids`, `GET /bids/mine`, `GET /bids?jobId=`, `GET /bids/bidders/:id`, `PATCH /bids/:id/withdraw`                                                                                                                                                                                 |
| Contracts | `POST /contracts`, `GET /contracts`, `GET /contracts/dashboard`, `GET /contracts/:id`, `POST /contracts/:id/checkout`, `POST /contracts/:id/refresh-payment`, `POST /contracts/:id/deliver`, `POST /contracts/:id/approve`, `POST /contracts/:id/cancel`, `POST /contracts/:id/dispute` |
| Stripe    | `POST /stripe/onboarding-link`, `POST /stripe/refresh-status`, `GET /stripe/payouts`, `POST /stripe/webhook`                                                                                                                                                                            |
| Chat      | `GET /messages?contractId=`, `POST /messages`, `GET /messages/conversations`, `POST /messages/read`                                                                                                                                                                                     |
| Admin     | `GET /admin/overview`, `GET /admin/disputes`, `GET /admin/disputes/:id`, `POST /admin/disputes/:id/decide`, `GET /admin/users`, `POST /admin/users/:id/suspend`, `POST /admin/users/:id/unsuspend`, `GET /admin/contracts`                                                              |
| Socket.IO | `/socket.io` with the token in `auth.token`. The server emits `message:new { contractId }`                                                                                                                                                                                              |

## Deployment

Production runs on Vercel (frontend), Render (backend) and Neon (PostgreSQL). Both Vercel and Render deploy every push to `main`.

**1. Database (Neon).** Create a project and copy the direct connection string (pooling off, `?sslmode=require`). From `backend/`:

```powershell
$env:DATABASE_URL = "<connection string>"
npx --no-install prisma migrate deploy
$env:ADMIN_EMAIL = "you@example.com"; $env:ADMIN_NAME = "Your Name"; $env:ADMIN_PASSWORD = "<12+ characters>"
npm run db:create-admin
```

**2. Backend (Render web service)**

| Setting        | Value                                                                |
| -------------- | -------------------------------------------------------------------- |
| Root directory | `backend`                                                            |
| Build command  | `npm ci --include=dev && npx prisma migrate deploy && npm run build` |
| Start command  | `npm start`                                                          |
| Health check   | `/api/health`                                                        |

Set the backend variables from the table above, plus `NODE_ENV=production`. `FRONTEND_URL` must be the exact frontend domain (`https://…`, no trailing slash): it is the only origin CORS allows.

**3. Frontend (Vercel).** Root directory `frontend`, framework Vite. Set `VITE_API_BASE_URL` (`https://<backend>/api`), `VITE_SOCKET_URL` (`https://<backend>`) and `VITE_STRIPE_PUBLISHABLE_KEY`. They are built into the bundle, so redeploy after changing them.

**4. Stripe webhooks.** Create two endpoints with the URL `https://<backend>/api/stripe/webhook`:

| Events from        | Events                                                                   | Signing secret                  |
| ------------------ | ------------------------------------------------------------------------ | ------------------------------- |
| Your account       | `checkout.session.completed`, `checkout.session.async_payment_succeeded` | `STRIPE_WEBHOOK_SECRET`         |
| Connected accounts | `account.updated`                                                        | `STRIPE_CONNECT_WEBHOOK_SECRET` |

<details>
<summary>Troubleshooting</summary>

| Symptom                                 | Likely cause                                                      |
| --------------------------------------- | ----------------------------------------------------------------- |
| Build fails with `prisma: not found`    | `--include=dev` is missing from the build command                 |
| "Blocked by CORS policy" in the browser | `FRONTEND_URL` doesn't match the frontend domain exactly          |
| Stripe shows webhook `400` errors       | The endpoint's signing secret is missing or in the wrong variable |
| A page refresh returns 404 on Vercel    | The root directory isn't `frontend` (`vercel.json` is unused)     |
| The first request is slow               | Render's free plan sleeps after 15 idle minutes                   |

</details>

## Project structure

```
Freelancing-Platform/
├── backend/
│   ├── prisma/            # schema, migrations, seed, create-admin script
│   ├── src/
│   │   ├── config/        # environment variables (validated at startup)
│   │   ├── routes/        # Express routers, one per feature
│   │   ├── controllers/   # HTTP layer: request in, response out
│   │   ├── services/      # business logic (contracts, payouts, disputes, ...)
│   │   ├── validators/    # zod schemas
│   │   ├── middlewares/   # auth, validation, errors
│   │   ├── lib/           # Prisma, Stripe and Socket.IO clients
│   │   ├── app.ts         # builds the Express app
│   │   └── server.ts      # starts the server, Socket.IO and the scheduled check
│   └── tests/             # Jest + Supertest
├── frontend/
│   └── src/
│       ├── app/           # store, API client, router
│       ├── features/      # one folder per feature (jobs, bids, contracts, admin, ...)
│       ├── components/    # layout, shared pieces, shadcn/ui
│       └── lib/           # axios, socket, helpers
└── docs/                  # product spec, decisions, handover, flow, design
```

## Documentation

- [Product spec](docs/spec.md): features, rules and edge cases
- [Technical decisions](docs/decisions.md): every architecture decision with its options and tradeoffs
- [Flow](docs/flow.md): modules and how the main features work
- [Design](docs/design.md): page layouts
- [Handover](docs/handover.md): current status and known issues

## License

Released under the [MIT License](LICENSE).
