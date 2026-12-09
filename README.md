# FreelanceHub

A freelancing platform where employers post IT projects, freelancers bid, and the employer's payment is held in **escrow** until the work is delivered and approved. This way a freelancer never ends up unpaid after finishing the work. Each contract has a real-time chat. Payments run on Stripe Connect in **test mode** only.

- Product spec: [docs/spec.md](docs/spec.md)
- Technical decisions: [docs/decisions.md](docs/decisions.md)
- Current status and next steps: [docs/handover.md](docs/handover.md)

## Tech stack

React + Vite + Tailwind CSS · Node.js + Express · TypeScript · Prisma 6 · PostgreSQL · Stripe Connect (test mode) · Socket.IO · Jest + Playwright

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

### 1. Create the database

In pgAdmin, create an empty database named `freelancehub`.

### 2. Backend

```bash
cd backend
npm install                # also generates the Prisma client
cp .env.example .env       # then put your Postgres password in DATABASE_URL
npm run dev                # http://localhost:4000
```

### 3. Frontend (in a second terminal)

```bash
cd frontend
npm install
npm run dev                # http://localhost:5173
```

Open http://localhost:5173. The status page should show **API: ok** and **Database: ok**.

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

| Method | Path          | Response                                                              |
| ------ | ------------- | --------------------------------------------------------------------- |
| GET    | `/api/health` | `200 {"status":"ok","database":"ok"}` or `503 {..."database":"down"}` |
