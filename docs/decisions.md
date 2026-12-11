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

## D-012: Simpler MVP scope: spec v2 (2026-12-10)

- Problem: Spec v1 had too many sub-systems (dispute negotiation with splits, cancellation requests, several timers, two-sided fees, uploads) for a junior developer's prototype. It also left 14 questions open.
- Options:
  - A) Keep v1 and answer each question when its slice starts.
  - B) Cut to the core (escrow + Stripe + chat + roles + admin disputes) and answer everything now.
- Chosen: **B**. Spec v2 changes:
  - US/USD only. Money is whole-number cents, times are UTC.
  - Jobs have no deadline. The contract has a due date (funded date + delivery days) that is only shown.
  - Job states: `OPEN → IN_PROGRESS → COMPLETED / CANCELLED`. Edit and delete only while OPEN. No "closed" state (delete instead).
  - Everyone logged in browses jobs. Only freelancers bid. A bid can't be edited, only withdrawn (no re-bid on the same job). Employers see a freelancer's profile only if that freelancer bid on their job.
  - A freelancer needs a complete profile (bio, 1+ skill, location) and Stripe to bid. No hourly rate.
  - No "request changes" loop: the employer approves or disputes.
  - **Dispute:** either side opens one, and the admin decides release or refund. No split, no negotiation window.
  - **Cancellation:** either side before funding. After funding, only the freelancer (full refund). No `CancellationRequest` table.
  - **Fee:** only the freelancer pays, 10% (`PLATFORM_FEE_PERCENT`). The platform absorbs Stripe's processing fee.
  - 5 notification triggers. Text-only chat. No uploads in the MVP (links only). Search by title + skills.
  - No timers except the 7-day auto-release (plus retrying failed payouts in the same check).
- Why: Fewer states and payment paths mean fewer bugs around money, and code Harshal can fully explain. The interview story stays: escrow, the state machine, webhooks, idempotency, real-time chat.
- Tradeoff I accept: Less realistic dispute handling (no partial payouts). Employers can't cancel a funded contract on their own. The landing page fee example (5% / 10%) must be changed to "10% freelancer fee" (in Slice 5).
- Revisit if: The MVP is finished early. Then split payouts or file uploads are the first extras.

## D-013: Slice 3 data design: profiles and jobs (2026-12-10)

- Problem: Store profiles and jobs simply, ready for bids (Slice 4) and contracts (Slice 5).
- Options considered: one shared profile table vs two tables; skill and category tables vs arrays and an enum; `Decimal` vs cents; Postgres full-text search vs `ILIKE`.
- Chosen (simple defaults):
  - **Two tables**, `FreelancerProfile` and `EmployerProfile`, 1:1 with `User` (unique `userId`). **Changed 2026-12-10 (Harshal):** the empty profile row is **created at signup** (nested create in `registerUser`), and a data migration added one for every existing user. `GET /auth/me` (and login/signup) return the user **with** the profile. Editing is `PUT /auth/me/freelancer-profile` / `employer-profile` in `auth.service` (a plain `update`). There is no separate profile route, controller or service: fewer files, and no "maybe there is no profile" case. `profile.validator.ts` stays (the job validator reuses its image and skills checks).
  - Skills and portfolio links are **Postgres text arrays** (`String[]`). Skills are saved trimmed and lowercase.
  - The job category is a **Prisma enum**: `WEB_DEVELOPMENT, MOBILE_DEVELOPMENT, DESIGN, WRITING, DATA_AI, DEVOPS, OTHER`.
  - The budget is **`budgetCents Int`**, from $5 to $100,000.
  - Search: the title uses Prisma `contains` + `mode: 'insensitive'`, OR the skills use `has` (exact, lowercase). Category filter. Newest first. **Page numbers**, 12 per page (fills a 3-column grid).
  - Query strings are checked with a `validateQuery` middleware. It stores the cleaned values in `res.locals.query`, because `req.query` is read-only in Express 5. A bad uuid in `:id` gives 404, not 500.
  - Edit and delete are **plain CRUD**: `findUnique` → 404 if missing or someone else's → 409 if not OPEN → `update` / `delete` (Harshal chose readability). There is a tiny gap between the check and the write, which is acceptable for jobs. Money changes (Slice 7) must use a one-step conditional write instead. Deleting a job deletes its bids (cascade, from Slice 4).
- Why: These are the most common patterns, with no raw SQL and no extra tables, and they're easy to explain.
- Tradeoff I accept: A partial skill search ("rea" → "react") doesn't work. Adding a category needs a migration. Page numbers can skip or repeat a row if jobs are added while someone is paging.
- Revisit if: There are a lot of jobs (then use full-text search or cursor pagination).

## D-014: Images through Cloudinary, signed uploads (2026-12-10)

- Problem: Harshal wants a profile photo (both roles) and a cover image on each job, shown in a job grid. Files must survive deploys, so they can't be stored on the app server's disk.
- Options:
  - A) **Signed** upload from the browser to Cloudinary, where the backend creates the signature with the `cloudinary` npm package.
  - B) Unsigned upload preset (no backend code, but anyone who knows the preset name can upload to our account).
  - C) Upload through our server with `multer` (2 libraries, and our server carries every file).
- Chosen: **A**, with these simple defaults:
  - Two small endpoints: `POST /api/uploads/avatar-signature` (any logged-in user) and `POST /api/uploads/job-image-signature` (employers only). Each returns `{ cloudName, apiKey, timestamp, signature, folder, allowedFormats }`. Two paths instead of one with a body means the role check comes from `requireRole` and needs no extra validator. The **API secret never leaves the backend**. Folders: `freelancehub/avatars` and `freelancehub/jobs`.
  - The browser checks the type (JPG/PNG/WebP) and size (max 2 MB), then uploads directly to Cloudinary with `fetch`. It must **not** use our axios instance, because that would send our login token to Cloudinary.
  - Only the image URL is stored: `User.avatarUrl` (one column for both roles; it arrives with `/auth/me`, so the header shows it) and `Job.imageUrl` (optional; jobs without an image show a category placeholder).
  - The backend accepts an image URL only if it starts with `https://res.cloudinary.com/<our cloud name>/`.
  - Old images aren't deleted from Cloudinary (no `publicId` column).
  - Thumbnails are made by Cloudinary URL transforms in a small frontend helper: **`c_pad,b_auto`** = the whole image fits in the box, with the empty space filled by a colour from the image (Harshal didn't want images cropped or zoomed; was `c_fill`).
- Why: A real, common pattern (direct-to-storage upload with a server signature) with one small backend library, and no file traffic through our server.
- Tradeoff I accept: Unused images pile up in Cloudinary. The 2 MB limit is only checked in the browser (someone calling Cloudinary directly with a valid signature could upload a bigger image). That's fine for a test-mode prototype.
- Revisit if: The free storage fills up (then store `publicId` and delete replaced images), or real users arrive (then use a signed upload preset with a server-side size limit).

## D-015: Slice 4: Stripe Connect onboarding, webhook base and bids (2026-12-11)

- Problem: Freelancers must be able to receive money later (Slice 7), so they connect Stripe before bidding. Stripe tells us about changes through webhooks, which can arrive twice or out of order. Bids need simple, safe rules.
- Choices made by Harshal:
  1. **Library: `stripe`** (official Node SDK, v23, Node 20+). Options were the SDK or hand-written `fetch` calls plus our own signature check. The SDK also gives types and a test helper for signed webhooks.
  2. **Account creation: Accounts v1 with controller properties** set like Express: `stripe_dashboard.type = express`, `fees.payer = application`, `losses.payments = application`, `requirement_collection = stripe`. Options were (A) `type: 'express'` (what most tutorials show, now marked "deprecated for new platforms" by Stripe), (B) controller properties (Stripe's documented replacement for `type`, no API-version change) and (C) Accounts v2 (what Stripe points brand-new platforms to, but the docs example uses a preview API version, webhooks are "thin events", and onboarding and separate charges and transfers weren't confirmed). B keeps account links, snapshot webhooks, transfers and refunds on the well-documented v1 API. Country `US`, `business_type: individual`, capability `transfers` (if Stripe refuses transfers-only for US accounts, also request `card_payments`, harmless in test mode).
  3. **"Payouts ready" is updated two ways:** when the freelancer returns from Stripe the page calls `POST /api/stripe/refresh-status` (the backend asks Stripe with `accounts.retrieve`), and the `account.updated` webhook keeps it up to date later. Ready = `capabilities.transfers === 'active'` and `payouts_enabled`. Option rejected: webhook only (locally the badge would only change while `stripe listen` runs).
  4. **Bidder profile on its own page** (`/freelancers/:id`), loaded from `GET /api/bids/bidders/:freelancerId`: 404 unless that freelancer has a non-withdrawn bid on one of the employer's jobs. Option rejected: a side panel filled from the bids list (no endpoint). The endpoint lives in the bid feature because the access rule is about bids (no extra route/controller/service files).
- Defaults (agreed with the plan):
  - New fields: `FreelancerProfile.stripeAccountId` (unique, nullable) and `payoutsReady` (default false). Only the logged-in freelancer's own account is ever used; the client never sends an account id. The profile endpoint can't change these fields (zod drops unknown keys).
  - Creating the Stripe account sends an idempotency key `create-account-<userId>`, so two fast clicks can't make two accounts. Account links are made fresh on every click (one-time, expire in minutes). `return_url` = `<FRONTEND_URL>/payouts?stripe=return`, `refresh_url` = `<FRONTEND_URL>/payouts?stripe=refresh`.
  - **Webhook:** `POST /api/stripe/webhook`, no login. It gets the **raw body** (`express.raw` before `express.json()` in `app.ts`) because Stripe signs the exact bytes; `stripe.webhooks.constructEvent` checks the `Stripe-Signature` header with `STRIPE_WEBHOOK_SECRET` → 400 if it fails.
  - **Processed once:** in one DB transaction, first insert the event id into `processed_stripe_events` (primary key), then apply the change. A duplicate fails on the insert (Prisma P2002) and is skipped with 200. If applying fails, the insert is rolled back too, so Stripe's retry runs it again. Events we don't use are answered 200 and not stored.
  - Env: `STRIPE_SECRET_KEY` (the server refuses to start unless it begins with `sk_test_`: test mode only, D-004), `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL` (default `http://localhost:5173`).
  - Local webhooks: `stripe listen --events account.updated --forward-to localhost:4000/api/stripe/webhook` (Connect events go to the same URL by default).
  - **Bids:** `@@unique([jobId, freelancerId])` (also blocks re-bidding after a withdraw), price 500–10,000,000 cents, 1–90 days, cover message 20–2000 chars. Placing a bid checks: complete profile and payouts ready (else 403), job exists (404), job OPEN (409), not already bid (409, plus the unique index for the race, like signup). Withdraw is plain CRUD: find → 404 if missing or not yours → 409 unless PENDING and the job is OPEN → update. Deleting a job deletes its bids (cascade).
  - The employer's bid list hides withdrawn bids. Bid count (non-withdrawn) is added to job responses.
  - The "You'll receive" preview uses a 10% constant in the frontend. The backend calculates and stores the real fee in Slice 5.
  - Status codes: 403 = about you (role, profile, Stripe), 404 = missing or not yours, 409 = the record's state.
- Why: Stripe's hosted onboarding keeps identity and bank data away from us. "Insert first, then apply, in one transaction" lets the database refuse duplicates (no check-then-write gap). All of it stays on the documented v1 API that later slices (fund, transfer, refund) also use.
- Tradeoff I accept: Stripe doesn't promise event order, so an old `account.updated` arriving late could show an out-of-date badge until the next event or a re-check (fine for a prototype). Controller properties are still v1, which Stripe may stop offering to new platforms one day. A new Stripe account may need "Accounts v1" switched on.
- Revisit if: Stripe blocks v1 for our account (then move to Accounts v2), or real money is ever involved (D-004).
- Later (Slice 5): when "Accept bid" exists, Accept and Withdraw must both change a bid only while it is still `PENDING` (conditional update), so they can't both win.
