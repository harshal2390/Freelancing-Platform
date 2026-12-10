# Decisions

## D-001: App stack — React + Node/Express (TypeScript) + Prisma 6 (2026-12-09)

- Problem: Pick a stack that handles money safely, supports real-time chat, and shows real backend skills in interviews.
- Options: A) MERN (Mongo) / B) React + Express (TypeScript) + PostgreSQL + Socket.IO / C) Next.js + Supabase
- Chosen: **B**. React + Tailwind frontend, Node + Express backend in TypeScript, an ORM, and Socket.IO for chat. Backend layering is controller → service, with no repository layer.
- Why: Postgres transactions fit escrow. Building the backend yourself gives real things to talk about in interviews (state machine, webhooks, idempotency).
- Tradeoff I accept: More to learn and build than Supabase (SQL, TypeScript, migrations).
- Revisit if: Progress is far too slow, in which case reconsider Option C.
- ORM: **Prisma 6** (stable; chosen over Prisma 7 on 2026-12-09).
- Database runs as a **local PostgreSQL install** (no Docker). Backend and frontend run in two terminals (no `concurrently`).

## D-002: Database — PostgreSQL (2026-12-09)

- Problem: Store linked records (job → bid → contract → payment → dispute) and money safely.
- Options: A) PostgreSQL / B) MongoDB
- Chosen: **PostgreSQL**
- Why: Foreign keys, constraints and transactions. A unique constraint enforces "process each Stripe event once".
- Tradeoff I accept: The schema must be planned and migrated.
- Revisit if: Never, for the MVP.

## D-003: Auth — single JWT access token in localStorage, no refresh token (2026-12-09, revised)

- Problem: Sign-up and login with roles. REST calls (and Socket.IO later) need to know who the user is.
- Options considered for the refresh token: A) none (stateless refresh JWT) / B) refresh JWT + `tokenVersion` / C) hashed refresh token in the DB with rotation. Harshal chose to **postpone refresh tokens** and use only an access token for now.
- Chosen:
  - Hand-built auth. One **JWT access token** (HS256, carries only the user id as `sub`), lifetime `JWT_EXPIRES_IN` (default 1 day).
  - The frontend stores it in **localStorage** and sends `Authorization: Bearer <token>`. No cookies.
  - Passwords hashed with **bcryptjs** (cost 12). Passwords are limited to 72 bytes, bcrypt's maximum.
  - `requireAuth` **loads the user from the DB on every request**. A deleted or suspended user is therefore blocked at once, even with a token that hasn't expired yet.
  - Logout only deletes the token in the browser. On any 401, the frontend logs out and goes to /login.
  - Login gives the same "Invalid email or password" for an unknown email and a wrong password, and takes the same time for both.
- Why: Simplest working auth. Refresh tokens can be added later without changing the signup and login screens.
- Tradeoff I accept:
  - A token copied by an XSS attack works until it expires. Logout is not server-side.
  - Users must log in again when the token expires.
  - Keep the lifetime short and never render untrusted HTML (no `dangerouslySetInnerHTML`).
- Revisit if: Before real users, or when "log out of all devices" is needed. Then pick option B or C (see the conversation notes in the handover).

## D-004: Payments — Stripe Connect, Express accounts, separate charges and transfers, US test mode (2026-12-09)

- Problem: Hold the employer's money and decide later to release, refund or split it.
- Options: A) Separate charges and transfers / B) Destination charges / C) Authorise now, capture later
- Chosen: **A**, with the platform's Stripe account set to **US, test mode only**, and USD currency.
- Why: The only option that holds funds and allows a later release, refund or split. Choosing a US test account avoids India's Connect restrictions.
- Tradeoff I accept: The app must track who is owed what. Every transfer and refund uses an idempotency key, and webhooks are processed once only.
- Revisit if: The project ever handles real money. That would need a legal and licensing check plus live-mode review.
- Note: freelancer connected accounts should also be US test accounts, to avoid cross-border transfer rules.

## D-005: Timers — scheduled DB check (2026-12-09)

- Problem: Auto-release 7 days after delivery, plus other time-based rules.
- Options: A) Job queue (BullMQ + Redis) / B) Scheduled check every few minutes against Postgres
- Chosen: **B**
- Why: No extra infrastructure. Enough for this scale.
- Tradeoff I accept: Timers fire up to one interval late. The check must be safe to run twice.
- Revisit if: Many instances or high volume.

## D-006: Ratings & reviews removed from MVP (2026-12-09)

- Chosen: Removed. Dispute and cancellation follow the Upwork/Fiverr style (see spec E4, E5).

## D-007: Build plan, folder structure and naming (2026-12-09)

- Problem: 19 small slices was too many to track.
- Chosen: The MVP is built in **10 slices** (see handover.md). Standard folder layout and naming rules are written in CLAUDE.md ("Folder structure"). Prettier is used for formatting.
- Why: Fewer, bigger steps that are still each testable end to end. One naming style makes the code easy to read in interviews.
- Tradeoff I accept: Each slice is larger and takes longer to review.
- Revisit if: A slice gets too big to test in one sitting. Then split it.

## D-008: Libraries for auth, validation, frontend state and forms (2026-12-09)

- Chosen:
  - Backend: **bcryptjs** (password hashing), **jsonwebtoken** (JWT), **zod** (request validation).
  - Frontend: **react-router** (routing), **Redux Toolkit + RTK Query** (state and API calls), **react-hook-form** (forms).
- Why: Common, well documented, and work with our CommonJS + Jest backend. RTK Query gives caching and loading states for every API call.
- Tradeoff I accept: bcryptjs is slower than native argon2. RTK Query has a learning curve.
- Note: superseded in part by D-010 (axios under RTK Query; the health page was removed).

## D-009: No email in the product; one role per account; tests mock Prisma (2026-12-09)

- Chosen:
  - No email sending at all (no verification, no password reset, no notifications by email). No "forgot password".
  - One role per account (Freelancer or Employer). Admins are created by a seed script (Slice 9), never through signup.
  - Backend tests **mock Prisma** (no test database).
- Why: Smaller scope for the MVP. Tests run anywhere without PostgreSQL.
- Tradeoff I accept: Mocked tests can miss real SQL or constraint bugs. Keep checking new queries by hand (Prisma Studio) and in the Playwright test (Slice 10).
- Revisit if: A DB bug slips past the mocked tests. Then add a separate test database.

## D-010: Simpler code structure, axios, toasts and the design system (2026-12-09)

- Problem: Slice 2 was split into too many tiny files, there was no axios instance, there was no user feedback (toasts), and the UI looked plain.
- Chosen:
  - **Fewer files.** Backend: one routes/controller/service/validator file per feature, plus `auth.middleware.ts`. Frontend: feature folders (`features/auth/...`). Small helpers and components stay in the file that uses them.
  - **axios + RTK Query.** One axios instance (`lib/axios.ts`: base URL, adds the token) used by RTK Query through the `axiosBaseQuery` pattern (`app/api.ts`). A 401 while logged in → log out.
  - **Toasts:** sonner.
  - **UI:** shadcn/ui (Radix base, "Nova" preset: Geist font + lucide icons), emerald accent, **light + dark mode** with next-themes (saved in localStorage, no flash on load).
  - The Slice 1 health **page** was removed. The `GET /api/health` endpoint stays.
  - Landing page: in the MVP, written from landing-page research. Only true product guarantees as proof (no fake logos, stats or reviews), and the footer says it is a Stripe test-mode portfolio project.
  - Logged-out visitors can't browse jobs (login required). Post a job = one long page. Messages = an inbox page plus chat on the contract page. Full page plan: `docs/design.md`.
- Why: Standard, readable structure for interviews. RTK Query keeps caching and loading states while axios gives one clear place for HTTP setup. shadcn/ui gives a modern look while we own the component code.
- Tradeoff I accept: shadcn adds generated files in `components/ui/` and some dependencies (radix-ui, cn, class-variance-authority, next-themes, lucide-react, tw-animate-css, @fontsource-variable/geist).
- Revisit if: The bundle grows too big (lazy-load routes).

## D-011: Hide the password hash with Prisma `omit` + seed test users (2026-12-09)

- Decision:
  - `lib/prisma.ts` sets a global `omit: { user: { passwordHash: true } }`, so no query (`findUnique`, `findMany`, `create`, ...) returns the hash by default.
  - Only `loginUser` asks for it with `omit: { passwordHash: false }`.
  - `npm run db:seed` (backend) upserts 3 test users: `employer@`, `freelancer@` and `admin@freelancehub.test`, all with password `Password123!`. This is for local development only.
- Why:
  - Safe by default: a new endpoint can't leak the hash by mistake.
  - This removed the `toPublicUser` helper.
  - The seed gives every role a ready login for manual tests (admin can't sign up).
- Tradeoff I accept: Raw SQL (`$queryRaw`) skips `omit`, so never return users from raw SQL. The seed password is public, so never run the seed on a real database.
- Revisit if: We deploy somewhere shared. The seed must not run there.
