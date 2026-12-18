# FreelanceHub

Freelancehub is a platform that connect emplyer and freelancer for project work like any other platfrom like fivver upwork in that platfrom freelancer will apply to project employer can check applied ones and select best candidate and assign the project the main moto of this application is secure payment transcation between the employer and freelancer(Escrow Payment system) so that freelancer can never get scammed by employer also there will be chat system for so that employer and freelancer can talk with each toher

## Stack

- Language: TypeScript (frontend and backend)
- Frontend: React + Vite + Tailwind CSS
- Backend: Node.js + Express (layers: route -> controller -> service, no repository layer)
- ORM: Prisma 6
- Database: PostgreSQL 18 (installed locally, managed with pgAdmin)
- Payments: Stripe Connect, US / USD; test keys in development (see docs/decisions.md D-004, D-022)
- Auth: single JWT access token in localStorage (jsonwebtoken + bcryptjs), no refresh token yet
- Validation: zod (backend)
- Frontend: Redux Toolkit + RTK Query (through one axios instance), react-router, react-hook-form, sonner toasts
- UI: shadcn/ui (Radix, "Nova" preset, Geist font, lucide icons), emerald accent, light + dark mode (next-themes)
- Realtime: Socket.IO, for chat only (from Slice 6; no notifications, D-018)
- Tests: Jest + Supertest with Prisma mocked (backend)
- Formatting: Prettier
- Hosting (live, free tiers, D-024): frontend on Vercel, backend on Render, PostgreSQL on Neon, Stripe sandbox (test mode). `main` deploys. No Docker, no CI

## Commands

Run backend and frontend in two separate terminals.

- Install: `cd backend && npm install` and `cd frontend && npm install`
- Run dev: `cd backend && npm run dev` (API on http://localhost:4000) and `cd frontend && npm run dev` (app on http://localhost:5173)
- Test: `cd backend && npm test`
- Type-check / build: `npm run build` in each folder
- Format: `npm run format` in each folder
- Prisma: `npx prisma migrate dev` (apply schema changes), `npx prisma studio` (browse data)
- Test users: `npm run db:seed` (backend, local database only). Password `Password123!` for `employer@`, `freelancer@`, `admin@freelancehub.test`
- Live database: run Prisma in `backend/` with `npx --no-install prisma migrate deploy`; admins come from `npm run db:create-admin`. Never the seed (README, Deployment)

## Folder structure

Backend (`backend/src`):

- `server.ts` starts the server; `app.ts` builds the Express app (tests import it).
- `routes/index.ts` mounts all routers (+ the tiny `/health` handler). Per feature: `routes/<feature>.routes.ts` -> `controllers/<feature>.controller.ts` -> `services/<feature>.service.ts`, plus `validators/<feature>.validator.ts` (zod).
- `middlewares/`: `auth.middleware.ts` (requireAuth, requireRole), `validate.middleware.ts`, `error.middleware.ts`.
- `config/env.ts`, `lib/prisma.ts` (hides `passwordHash` from every query by default via Prisma `omit`), `utils/ApiError.ts`, `types/express.d.ts`.
- `prisma/schema.prisma`: DB tables. `tests/<feature>.test.ts`: Jest tests (Prisma mocked).

Frontend (`frontend/src`), organised by feature:

- `app/`: `store.ts` (store + typed hooks), `api.ts` (RTK Query base API using axios), `router.tsx` (routes + route guards).
- `lib/`: `axios.ts` (the one axios instance, token helpers, `toApiError`), `utils.ts` (`cn`).
- `features/<feature>/`: everything for one feature: `<feature>Api.ts` (endpoints + types), `<feature>Slice.ts` if needed, and its pages (`LoginPage.tsx`, ...).
- `components/`: app-wide pieces (`AppLayout.tsx`, `shared.tsx`). `components/ui/`: shadcn components (generated: add with `npx shadcn@latest add <name>`).
- `styles/index.css`: Tailwind + theme colours (light `:root`, dark `.dark`).

Keep it simple:

- One file per feature per layer. Don't create a file for a single small function or a tiny component: keep it in the file that uses it, and extract only when reused in several places.
- Small sections of a big page are local functions in the same file (see `LandingPage.tsx`).
- Show feedback with `toast` (sonner). Field errors go under the input.

Naming:

- Backend: `<feature>.<layer>.ts` (`auth.routes.ts`, `auth.service.ts`). Classes `PascalCase.ts` (`ApiError.ts`).
- Frontend: components and pages `PascalCase.tsx`; other files `camelCase.ts` (`authApi.ts`, `authSlice.ts`).
- Functions are verbs that say what they do: `registerUser`, `releaseEscrowPayment`.
- Controllers never contain business logic. Services never touch `req`/`res`.

## Working rules

- I Harshal own all decisions. For architecture, libraries, database design, security or payments: give 2-3 options with tradeoffs and wait for my choice.
- Plan first. List the files you will change and why. Wait for my "go" before editing.
- One small task at a time. Don't touch files outside the task.
- Never mix refactor, bug fix and new feature in one change.
- Don't add a new library without asking.
- After each change: what changed, why, how to test it.
- Use simple English. Explain any new concept in 3-4 lines.
- If unsure, say so. Don't guess or invent APIs.

## Session start

Read docs/handover.md, docs/decisions.md, docs/spec.md. Tell me in 5 lines where we are.

## Session end

Update docs/handover.md. Add new decisions to docs/decisions.md.
