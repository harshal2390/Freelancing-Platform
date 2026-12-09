# FreelanceHub

Freelancehub is a platform that connect emplyer and freelancer for project work like any other platfrom like fivver upwork in that platfrom freelancer will apply to project employer can check applied ones and select best candidate and assign the project the main moto of this application is secure payment transcation between the employer and freelancer(Escrow Payment system) so that freelancer can never get scammed by employer also there will be chat system for so that employer and freelancer can talk with each toher

## Stack

- Language: TypeScript (frontend and backend)
- Frontend: React + Vite + Tailwind CSS
- Backend: Node.js + Express (layers: route -> controller -> service, no repository layer)
- ORM: Prisma 6
- Database: PostgreSQL 18 (installed locally, managed with pgAdmin)
- Payments: Stripe Connect, US test mode (see docs/decisions.md D-004)
- Realtime: Socket.IO (from Slice 6)
- Tests: Jest + Supertest (backend), Playwright (end-to-end, Slice 10)
- Formatting: Prettier

## Commands

Run backend and frontend in two separate terminals.

- Install: `cd backend && npm install` and `cd frontend && npm install`
- Run dev: `cd backend && npm run dev` (API on http://localhost:4000) and `cd frontend && npm run dev` (app on http://localhost:5173)
- Test: `cd backend && npm test`
- Type-check / build: `npm run build` in each folder
- Format: `npm run format` in each folder
- Prisma: `npx prisma migrate dev` (apply schema changes), `npx prisma studio` (browse data)

## Folder structure

- `backend/src/server.ts`: starts the HTTP server. `app.ts` builds the Express app (tests import it).
- `backend/src/routes` -> `controllers` -> `services`: routes map URLs, controllers read the request and send the response, services hold all logic and DB access.
- `backend/src/config`, `lib`, `middlewares`, `utils`, `types`, `validators`, `sockets`, `jobs`: setup, shared clients, Express middlewares, helpers, types, request validation, Socket.IO, scheduled checks.
- `backend/prisma/schema.prisma`: DB tables. `backend/tests/`: Jest tests.
- `frontend/src/api`: one file per backend area (`health.api.ts`), all using `http-client.ts`.
- `frontend/src/pages`, `components`, `hooks`, `context`, `routes`, `types`, `utils`, `styles`.

Naming:
- Backend files: `kebab-case.<layer>.ts` (e.g. `auth.controller.ts`, `auth.service.ts`, `auth.routes.ts`).
- React components and pages: `PascalCase.tsx`. Hooks: `useSomething.ts`.
- Functions are verbs that say what they do: `getHealthStatus`, `checkDatabaseConnection`, `releaseEscrowPayment`.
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
