# Decisions

## D-001: App stack — React + Node/Express (TypeScript) + Prisma 6 (2026-12-09)

- Problem: Pick a stack that handles money safely and supports real-time chat.
- Options: A) MERN (Mongo) / B) React + Express (TypeScript) + PostgreSQL + Socket.IO / C) Next.js + Supabase
- Chosen: **B**. React + Tailwind frontend, Node + Express backend in TypeScript, an ORM, and Socket.IO for chat. Backend layering is controller → service, with no repository layer.
- Why: Postgres transactions fit escrow. Owning the backend gives full control over the money logic (state machine, webhooks, idempotency).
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
- Revisit if: Live payments are switched on. That needs a legal and licensing check plus Stripe's live-mode review. Until then a "Test environment" notice shows in the app (D-022).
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
- Why: Fewer, bigger steps that are still each testable from the UI to the database. One naming style makes the code easy to read.
- Tradeoff I accept: Each slice is larger and takes longer to review.
- Revisit if: A slice gets too big to test in one sitting. Then split it.
- Changed 2026-12-12 (D-018): Slices 8 and 9 were merged, so the MVP has **9 slices**. The old Slice 10 is now Slice 9.
- Changed 2026-12-17 (D-023): Slice 9 was dropped, so the MVP has **8 slices**.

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
  - One role per account (Freelancer or Employer). Admins are created by a seed script (Slice 9; Slice 8 since D-018), never through signup.
  - Backend tests **mock Prisma** (no test database).
- Why: Smaller scope for the MVP. Tests run anywhere without PostgreSQL.
- Tradeoff I accept: Mocked tests can miss real SQL or constraint bugs. Keep checking new queries by hand (Prisma Studio and the browser).
- Revisit if: A DB bug slips past the mocked tests. Then add a separate test database.

## D-010: Simpler code structure, axios, toasts and the design system (2026-12-09)

- Problem: Slice 2 was split into too many tiny files, there was no axios instance, there was no user feedback (toasts), and the UI looked plain.
- Chosen:
  - **Fewer files.** Backend: one routes/controller/service/validator file per feature, plus `auth.middleware.ts`. Frontend: feature folders (`features/auth/...`). Small helpers and components stay in the file that uses them.
  - **axios + RTK Query.** One axios instance (`lib/axios.ts`: base URL, adds the token) used by RTK Query through the `axiosBaseQuery` pattern (`app/api.ts`). A 401 while logged in → log out.
  - **Toasts:** sonner.
  - **UI:** shadcn/ui (Radix base, "Nova" preset: Geist font + lucide icons), emerald accent, **light + dark mode** with next-themes (saved in localStorage, no flash on load).
  - The Slice 1 health **page** was removed. The `GET /api/health` endpoint stays.
  - Landing page: in the MVP, written from landing-page research. Only true product guarantees as proof (no fake logos, stats or reviews). The footer says payments are processed by Stripe (changed 2026-12-17, D-022).
  - Logged-out visitors can't browse jobs (login required). Post a job = one long page. Messages = an inbox page plus chat on the contract page. Full page plan: `docs/design.md`.
- Why: Standard, readable structure. RTK Query keeps caching and loading states while axios gives one clear place for HTTP setup. shadcn/ui gives a modern look while we own the component code.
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

- Problem: Spec v1 had too many sub-systems (dispute negotiation with splits, cancellation requests, several timers, two-sided fees, uploads) for a first release. It also left 14 questions open.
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
  - 5 notification triggers (removed by D-018). Text-only chat. No uploads in the MVP (links only). Search by title + skills.
  - No timers except the 7-day auto-release (plus retrying failed payouts in the same check).
- Why: Fewer states and payment paths mean fewer bugs around money, and code the team fully understands. The core stays: escrow, the state machine, webhooks, idempotency, real-time chat.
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
- Tradeoff I accept: Unused images pile up in Cloudinary. The 2 MB limit is only checked in the browser (someone calling Cloudinary directly with a valid signature could upload a bigger image). Acceptable for the first release.
- Revisit if: The free storage fills up (then store `publicId` and delete replaced images), or real users arrive (then use a signed upload preset with a server-side size limit).

## D-015: Slice 4: Stripe Connect onboarding, webhook base and bids (2026-12-11)

- Problem: Freelancers must be able to receive money later (Slice 7), so they connect Stripe before bidding. Stripe tells us about changes through webhooks, which can arrive twice or out of order. Bids need simple, safe rules.
- Choices made by Harshal:
  1. **Library: `stripe`** (official Node SDK, v23, Node 20+). Options were the SDK or hand-written `fetch` calls plus our own signature check. The SDK also gives types and a test helper for signed webhooks.
  2. **Account creation: Accounts v1 with controller properties** set like Express: `stripe_dashboard.type = express`, `fees.payer = application`, `losses.payments = application`, `requirement_collection = stripe`. Options were (A) `type: 'express'` (what most tutorials show, now marked "deprecated for new platforms" by Stripe), (B) controller properties (Stripe's documented replacement for `type`, no API-version change) and (C) Accounts v2 (what Stripe points brand-new platforms to, but the docs example uses a preview API version, webhooks are "thin events", and onboarding and separate charges and transfers weren't confirmed). B keeps account links, snapshot webhooks, transfers and refunds on the well-documented v1 API. Country `US`, `business_type: individual`, capability `transfers` only (tested 2026-12-11: Stripe accepts it for US accounts, so `card_payments` isn't needed).
  3. **"Payouts ready" is updated two ways:** when the freelancer returns from Stripe the page calls `POST /api/stripe/refresh-status` (the backend asks Stripe with `accounts.retrieve`), and the `account.updated` webhook keeps it up to date later. Ready = `capabilities.transfers === 'active'` and `payouts_enabled`. Option rejected: webhook only (locally the badge would only change while `stripe listen` runs).
  4. **Bidder profile on its own page** (`/freelancers/:id`), loaded from `GET /api/bids/bidders/:freelancerId`: 404 unless that freelancer has a non-withdrawn bid on one of the employer's jobs. Option rejected: a side panel filled from the bids list (no endpoint). The endpoint lives in the bid feature because the access rule is about bids (no extra route/controller/service files).
- Defaults (agreed with the plan):
  - New fields: `FreelancerProfile.stripeAccountId` (unique, nullable) and `payoutsReady` (default false). Only the logged-in freelancer's own account is ever used; the client never sends an account id. The profile endpoint can't change these fields (zod drops unknown keys).
  - Creating the Stripe account sends an idempotency key `create-account-<userId>`, so two fast clicks can't make two accounts. Account links are made fresh on every click (one-time, expire in minutes). `return_url` = `<FRONTEND_URL>/payouts?stripe=return`, `refresh_url` = `<FRONTEND_URL>/payouts?stripe=refresh`.
  - **Webhook:** `POST /api/stripe/webhook`, no login. It gets the **raw body** (`express.raw` before `express.json()` in `app.ts`) because Stripe signs the exact bytes; `stripe.webhooks.constructEvent` checks the `Stripe-Signature` header with `STRIPE_WEBHOOK_SECRET` → 400 if it fails.
  - **Processed once:** in one DB transaction, first insert the event id into `processed_stripe_events` (primary key), then apply the change. A duplicate fails on the insert (Prisma P2002) and is skipped with 200. If applying fails, the insert is rolled back too, so Stripe's retry runs it again. Events we don't use are answered 200 and not stored.
  - Env: `STRIPE_SECRET_KEY` (the server refuses to start unless it begins with `sk_test_`: test mode only, D-004), `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL` (default `http://localhost:5173`).
  - Local webhooks: `stripe listen --events account.updated --forward-to localhost:4000/api/stripe/webhook` (Connect events go to the same URL by default). `STRIPE_WEBHOOK_SECRET` must be the secret printed by that same `stripe listen`; with any other secret every event gets 400 (seen 2026-12-11). If the CLI's saved login is a different Stripe account (403 "Permission denied"), run it with the sandbox's test key (`STRIPE_API_KEY` set in that terminal).
  - **Bids:** `@@unique([jobId, freelancerId])` (also blocks re-bidding after a withdraw), price 500–10,000,000 cents, 1–90 days, cover message 20–2000 chars. Placing a bid checks: complete profile and payouts ready (else 403), job exists (404), job OPEN (409), not already bid (409, plus the unique index for the race, like signup). Withdraw is plain CRUD: find → 404 if missing or not yours → 409 unless PENDING and the job is OPEN → update. Deleting a job deletes its bids (cascade).
  - The employer's bid list hides withdrawn bids. Bid count (non-withdrawn) is added to job responses.
  - The "You'll receive" preview uses a 10% constant in the frontend. The backend calculates and stores the real fee in Slice 5.
  - Status codes: 403 = about you (role, profile, Stripe), 404 = missing or not yours, 409 = the record's state.
- Why: Stripe's hosted onboarding keeps identity and bank data away from us. "Insert first, then apply, in one transaction" lets the database refuse duplicates (no check-then-write gap). All of it stays on the documented v1 API that later slices (fund, transfer, refund) also use.
- Tradeoff I accept: Stripe doesn't promise event order, so an old `account.updated` arriving late could show an out-of-date badge until the next event or a re-check (acceptable for the first release). Controller properties are still v1, which Stripe may stop offering to new platforms one day. A new Stripe account may need "Accounts v1" switched on.
- Revisit if: Stripe blocks v1 for our account (then move to Accounts v2), or live payments are switched on (D-004).
- Later (Slice 5): when "Accept bid" exists, Accept and Withdraw must both change a bid only while it is still `PENDING` (conditional update), so they can't both win.
- Checked after building (2026-12-11, Slice 4 done as `c810cbd`): the platform sandbox is a US account in USD, so D-004's setup holds. One onboarding sends several `account.updated` events (6 in the test), so `processed_stripe_events` gets one row per event, as designed. Whether the webhook should re-read the account from Stripe (event order, E16) is still open: see handover, "Known bugs".

## D-016: Slice 5: hire → contract → fund escrow (2026-12-11)

- Problem: The employer hires one freelancer from the bids, and must pay the full price into escrow before work starts. Two hires, or a hire and a withdraw, can happen at the same moment. The payment result reaches us twice (the browser and the webhook), and Stripe may send an event more than once.
- Choices made by Harshal:
  1. **Payment form: the Payment Element on our own contract page, backed by a Checkout Session** (`ui_mode: 'elements'`). New frontend libraries `@stripe/stripe-js` (v10) and `@stripe/react-stripe-js` (v8: `CheckoutElementsProvider`, `useCheckoutElements`, `PaymentElement` from `@stripe/react-stripe-js/checkout`), plus the publishable key `VITE_STRIPE_PUBLISHABLE_KEY` (must start with `pk_test_`). Options were (A) Stripe's hosted Checkout page (redirect, no library) and (B) embedded Checkout (Stripe's whole form inside our page). Even with the Payment Element, Stripe recommends a Checkout Session behind it rather than a bare PaymentIntent.
  2. **A contract becomes ACTIVE two ways:** after paying, the page calls `POST /api/contracts/:id/refresh-payment` (the backend asks Stripe about the session it saved: coming back isn't proof), and the webhook handles `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Both call one function, `fundContractFromSession`, that is safe to run twice. Option rejected: webhook only (locally nothing would happen without `stripe listen`).
  3. **Payments table: a row only when Stripe confirms money moved.** Slice 5 writes the charge (`CHARGE`, `SUCCEEDED`, `stripeId` = the PaymentIntent id `pi_…`, unique). The contract keeps its latest Checkout Session id (`checkoutSessionId`) to reuse it. Failed or abandoned attempts leave no row (Stripe keeps them; the contract stays AWAITING_FUNDING, E6). Option rejected: a row per attempt (PENDING, then SUCCEEDED/FAILED), which needs `checkout.session.expired` handling and more syncing. Slice 7 still saves failed transfers as `FAILED` (spec §3.6).
- Defaults (agreed with the plan):
  - **Hire API:** `POST /api/contracts` with `{ bidId }` (employer). **One DB transaction with conditional updates**, in this order: job `OPEN → IN_PROGRESS`, the chosen bid `PENDING → ACCEPTED`, other pending bids `→ REJECTED`, then create the contract. If an update changes 0 rows → 409 and everything rolls back. The job goes first: updating it locks the job row, so a second hire waits, then sees `IN_PROGRESS` and gets 409. `jobId` and `bidId` are unique on contracts as a last guard. Hire doesn't re-check the freelancer's Stripe status (E15: existing bids stay; payout problems are E7).
  - **Withdraw is a conditional update** too (`updateMany where status = PENDING and job OPEN`; 0 rows → 409), so a hire and a withdraw can't both win. This finishes D-015's "Later" note.
  - **Contract fields:** job, bid, employer, freelancer, `priceCents`, `freelancerFeeCents`, `deliveryDays` (a copy of the deal, so the contract never depends on the bid), `status`, `checkoutSessionId`, `fundedAt`, `dueAt`, timestamps. Later columns (delivery, auto-release, completion, cancellation) come with their slices. The full `ContractStatus` list from spec §3.5 exists now; Slice 5 uses `AWAITING_FUNDING` and `ACTIVE`. The allowed-transitions table comes in Slice 7.
  - **Fee:** `PLATFORM_FEE_PERCENT` env (default 10, a whole number 0–50). Fee = `Math.round(price × percent / 100)` in cents, saved on the contract at hire. The hire dialog shows a preview with the frontend's 10% constant.
  - **Who sees what:** `GET /api/contracts?status=` lists only your own contracts (employer or freelancer). `GET /api/contracts/:id` is 404 for anyone but its two parties. Only the employer pays (`POST /:id/checkout`, `POST /:id/refresh-payment`; freelancer → 403), and only while AWAITING_FUNDING (409). Responses include the job (title, description) and both sides' public details, never emails, Stripe ids or `checkoutSessionId` (Prisma `omit`).
  - **The Checkout Session:** `ui_mode: 'elements'`, `mode: 'payment'`, one line item "Escrow: <job title>" priced from our DB (USD), `customer_email` = the employer's account email (Stripe needs a payer email; it only goes to Stripe), `client_reference_id` = contract id, `payment_intent_data.transfer_group` = contract id (links the charge to Slice 7's transfer), `return_url` = `<FRONTEND_URL>/contracts/<id>?payment=return` (only for payment methods that redirect), Stripe's default 24 h expiry, `integration_identifier` (a fixed label for Stripe's reports). No `payment_method_types`: the Dashboard decides the methods.
  - **Paying again:** the endpoint returns the client secret of the saved session while it's open (no second session). After it expires, or a bank payment fails, it creates a new one. If the saved session is already paid, it funds the contract and answers 409; if a bank payment is still processing, 409. The idempotency key is `checkout-<contractId>-<previous session id or "first">`, so two clicks or two tabs get the same session and the employer can't pay twice.
  - **`fundContractFromSession`:** only when `payment_status` is `paid`, the contract (from `client_reference_id`) exists, and amount and currency match. Then `AWAITING_FUNDING → ACTIVE` with `fundedAt` = now and `dueAt` = now + delivery days (conditional update), and the `CHARGE` payment row. 0 rows changed → nothing more (the other path won). A payment for a contract that is no longer awaiting funding is logged for a manual refund (Slice 8 automates refunds).
  - **Webhook:** each handled event is still processed once (D-015). A failed bank payment changes nothing in our DB (E6), so `async_payment_failed` isn't handled. (It was meant for a Slice 6 notification. There are none since D-018: the employer sees the contract still awaiting funding and pays again.) Local: `stripe listen --events "account.updated,checkout.session.completed,checkout.session.async_payment_succeeded" --forward-to localhost:4000/api/stripe/webhook`.
  - **Frontend:** Hire opens a confirm dialog with the breakdown, then goes to the contract page. The employer sees the breakdown, then "Fund escrow" shows the Payment Element and a "Pay $X" button (`checkout.confirm({ redirect: 'if_required' })`), then the page asks the backend to check the payment. New pages `/contracts` (tabs: Awaiting funding · Active · Completed · Cancelled) and `/contracts/:id` (escrow tracker, payment summary, due date + Overdue badge). Landing page fees: 10% freelancer fee only. Importing `@stripe/stripe-js` loads Stripe's script on every page (the library's default, which Stripe recommends for fraud detection); `@stripe/stripe-js/pure` would load it only when paying. The page creates Stripe.js only with a `pk_test_` key, otherwise it shows a setup note.
- Why: The Payment Element keeps the employer on our page while card details still go only to Stripe. One idempotent fund function with a conditional update means the webhook and the page can both run it, even at once, and money is recorded once. A transaction with conditional updates stops double hires without extra locks or tables.
- Tradeoff I accept: two more frontend libraries and a publishable key to manage. We hold the money in the platform's balance (D-004), so Slice 8 must refund any payment that arrives for a contract that can't use it. Test charges land in Stripe's pending balance, which Slice 7's transfers must plan for.
- Revisit if: Stripe changes the Checkout Sessions + Elements API again (it was renamed from `ui_mode: 'custom'` to `'elements'`), or we need saved cards or partial payments.

## D-017: The escrow payment form in its own file (2026-12-11)

- Problem: `ContractDetailPage.tsx` had grown to 509 lines with 10 pieces. Only 3 of them call a server, and the Stripe code sat between display-only pieces, so it was hard to follow who calls whom. Slices 7 and 8 add more action cards to this page.
- Options: (A) keep one file, as our rule says (page sections stay in the page, D-010); (B) move the payment part to its own file; (C) one file per component (6 new files, so following one click means jumping through 4 files).
- Chosen by Harshal: **B.** `features/contracts/FundEscrowCard.tsx` holds the Stripe setup (`stripePromise`, `getStripeAppearance`), `PaymentForm` and `FundEscrowCard` (the default export). `ContractDetailPage.tsx` keeps the loading, the layout and the display-only pieces. A comment at the top of `FundEscrowCard.tsx` lists the payment flow in 6 steps (who calls whom across `ContractDetailPage.tsx`, `FundEscrowCard.tsx` and `contractsApi.ts`), and the other two files point to it.
- Why: all of the browser's Stripe code is in one file and the page file has none, so each file is easier to read and the payment flow has one place to start from.
- Tradeoff I accept: an exception to "extract only when reused" (CLAUDE.md, D-010): the card is used in one place only.
- Revisit if: Slice 7 adds the deliver and release cards. Decide then whether they follow the same pattern.

## D-018: Plan change: no notifications, Socket.IO for chat only, Slices 8 and 9 merged (2026-12-12)

- Problem: Slice 6 had two features: real-time chat and in-app notifications (a bell with 5 triggers, spec §3.11). Notifications would add a table, a bell and live pushes, plus calls from the bid, contract and payment code. The build plan also had 10 slices.
- Options: A) keep chat and notifications in Slice 6 / B) chat only, no notifications.
- Chosen by Harshal: **B**, and two slices merged:
  - **No notifications at all:** no bell, no `Notification` table, no triggers, and still no email or SMS. People see a change (a new bid, a hire, funding, delivery, a payout) when they open or refresh the page.
  - **Socket.IO is used only for chat** (Slice 6). The details are decided in the Slice 6 plan.
  - **Slices 8 and 9 merged** into "Slice 8: cancellation + disputes + admin panel". The old Slice 10 is now **Slice 9**, so the MVP has **9 slices** (D-007 said 10). Slice 9 was dropped later (D-023).
- Why: a smaller Slice 6 with one real-time feature that is fully understood and tested. The core stays: escrow, the state machine, webhooks, idempotency, real-time chat. The dispute queue is the admin's main job, so disputes and the admin panel fit in one slice.
- Tradeoff I accept:
  - Nobody is alerted to anything: users open a page to see news.
  - `checkout.session.async_payment_failed` stays unhandled. A failed bank payment changes nothing in our DB (E6). The employer sees the contract still "Awaiting funding" and pays again (the checkout endpoint already makes a new session after a failed payment).
  - The merged Slice 8 is big (refunds, disputes, admin lists, suspend). If it can't be tested in one sitting, split it again (D-007).
- Revisit if: users need alerts after the MVP. Notifications could then reuse the chat's Socket.IO connection.

## D-019: Slice 6: real-time chat with a socket "doorbell" (2026-12-12)

- Problem: The two sides of a contract need live, text-only chat, kept forever and closed to everyone else (spec §3.10). The browser must hear about a new message without asking again and again. Socket.IO is a new library, and a socket needs its own login check.
- Choices made by Harshal:
  1. **Library:** `socket.io` 4.8 (backend) and `socket.io-client` 4.8 (frontend), the Socket.IO named in D-001. Plain `ws` would mean building reconnects, rooms and the login step by hand. Server-Sent Events can't send our `Authorization` header.
  2. **REST for the data, the socket only rings a doorbell.** Reading and sending are normal REST calls (route → controller → service, `requireAuth`, zod, Supertest tests). After a message is saved, the server emits `message:new { contractId }` to both people's own rooms (`user:<id>`), and their browsers reload the chat through RTK Query (tag invalidation). Options rejected: (B) push the whole message and edit the RTK cache, (C) send over the socket with acks and one room per contract, (D) socket only, with no chat REST endpoints.
  3. **Inbox with unread counts:** each message has `read_at` (empty = the other person hasn't opened it). The chat marks the other person's messages read when it shows them. The Messages page lists your conversations with the last message and an unread count. Options rejected: (B) an inbox without counts, (C) no inbox.
  4. **Socket login: the token goes in the handshake's `auth` field.** `authenticateSocket` (next to `requireAuth`) verifies the JWT and re-reads the user (missing or suspended → refused), once per connection. Options rejected: the token in the URL (URLs end up in logs), a cookie (we have none, D-003).
- Defaults (agreed with the plan):
  - **Table `messages`:** `id`, `contract_id`, `sender_id`, `text` (1–2000 characters, saved trimmed), `read_at` (nullable), `created_at`, and an index on (`contract_id`, `created_at`). No receiver column: a contract has exactly two people. Foreign keys are `RESTRICT`, like payments.
  - **API** (only a contract's employer and freelancer; anyone else 404; admins 403 until Slice 8): `GET /api/messages?contractId=` (every message, oldest first) and `POST /api/messages` `{ contractId, text }` (201, then the doorbell; 409 once the contract is COMPLETED or CANCELLED). Part B adds `GET /api/messages/conversations` and `POST /api/messages/read` `{ contractId }`.
  - The closed check is check-then-write, like jobs (D-013): a message that slips in as the contract closes is harmless, unlike money.
  - The socket server lives in `lib/socket.ts` (like `lib/stripe.ts`) and shares port 4000 with Express. Services call `emitToUsers(userIds, event, data)`, which does nothing when the socket server isn't started (tests).
  - **Frontend:** one connection in `lib/socket.ts` (it doesn't connect by itself, and it sends the current token on every connect). `AppLayout` connects while you're logged in and disconnects on logout. On a ring it invalidates that chat's tag. On every `connect` (also after a reconnect) and when the browser is back online, it invalidates all chats, because rings sent while offline are lost and fetches fail while offline. Vite forwards `/socket.io` with `ws: true`. `ChatPanel.tsx` has its own file (the D-017 pattern: the contract page is already long). No badge in the sidebar or header (D-018).
  - Messages are plain text rendered by React (never HTML).
  - Built in two parts with a checkpoint: Part A = the live chat on the contract page, Part B = the inbox and unread counts.
  - **Inbox (Part B):** each row is the contract with the same public details as the contract pages (`contractView`: no emails, no Checkout Session id), its last message and the unread count (the other person's messages without `read_at`). The most recent chat first; a chat with no messages counts from the hire. A row opens `/contracts/:id#chat`. A ring also invalidates the `'Conversation'` tag, so an open inbox updates live.
  - **Mark read:** `ChatPanel` calls `POST /api/messages/read` whenever it shows an unread message from the other person: when it opens, and again when a new one arrives while it's open. It marks only the other person's messages, also on closed contracts, and rings no one.
  - Tests: Supertest with Prisma and `lib/socket` mocked. The socket login check is tested with fake socket objects (no extra library).
- Why: Only the socket is new; everything else reuses what Slices 2–5 built and tested. The socket never carries message text, so it can't show anyone data that the REST access check didn't allow. The chat still loads and sends while the socket reconnects.
- Tradeoff I accept:
  - One extra GET per message in each open chat, and it reloads the whole history (fine for small chats).
  - A socket opened before a suspension keeps getting rings (contract ids, no text) until it disconnects. Slice 8 closes it when the admin suspends the user.
  - A socket whose token expires stays open until the next REST call logs the user out.
  - A chat that is open counts as read, even in a background tab.
  - The inbox query loads every message of your chats to pick the last one (Prisma), which is fine while chats are small.
- Revisit if: chats get long (then page the history, or push the message itself, option B).

## D-020: Slice 7: delivery, approval, auto-release and payout (2026-12-13)

- Problem: After the work is done the money must leave escrow exactly once: when the employer approves, or 7 days after delivery if the employer does nothing (spec §3.6). An approval and the auto-release can happen at the same moment (E11). A transfer can fail, and must then be retried later. Test charges land in Stripe's pending balance, so a transfer can fail for lack of available money.
- Choices made by Harshal:
  1. **Where the money comes from: a plain transfer from the platform's available balance** (no `source_transaction`). Harshal adds test money to the platform's available balance (Stripe's test card `4000 0000 0000 0077` puts a charge straight into the available balance). Too little balance → the transfer fails → `FAILED` payment, "Payout on hold", and the scheduled check retries. Option rejected: `source_transaction` = the contract's charge (the transfer waits for that charge's money, but the code must look up the charge id).
  2. **Order of work: Stripe first, then one DB transaction.** The transfer uses the idempotency key `transfer-<contractId>-<attempt>`, where attempt = the number of `FAILED` transfer rows of the contract. Then one transaction: a conditional update `DELIVERED → COMPLETED` (`updateMany where status = DELIVERED`), the `TRANSFER` payment row and the job `IN_PROGRESS → COMPLETED`. An approval and the auto-release at the same moment send the same key, so Stripe returns the same transfer and only one DB update wins (E11). If the server stops between Stripe and the DB, the next check sends the same key and gets the same transfer back (Stripe keeps keys for at least 24 hours). Option rejected: a `RELEASING` status saved before calling Stripe (one more state to recover from).
  3. **Scheduler: the `node-cron` library** (v4, ships its own types, no dependencies), started in `server.ts` and stopped on shutdown. Option rejected: a plain `setInterval` (no new library).
  4. **Payouts list now:** `GET /api/stripe/payouts` (freelancer) and a list on the Payouts page.
  5. **The `account.updated` webhook re-reads the account from Stripe** (`stripe.accounts.retrieve`) instead of trusting the event body, so a late, old event can't show an out-of-date badge (E16). This closes the open point from D-015.
- Defaults (agreed with the plan):
  - **New contract columns:** `delivery_message` (optional, 0–2000, saved trimmed, empty → null), `delivered_at`, `auto_release_at` (= delivered_at + `AUTO_RELEASE_MINUTES`, default 10080 = 7 days; a small value makes testing quick), `approved_at`, `completed_at`. `payments.stripe_id` becomes nullable (a failed transfer has no Stripe id; Postgres allows many nulls in a unique column).
  - **Allowed transitions** in `contract.service.ts` (`ALLOWED_TRANSITIONS`): AWAITING_FUNDING → ACTIVE / CANCELLED; ACTIVE → DELIVERED / CANCELLED / DISPUTED; DELIVERED → COMPLETED / CANCELLED / DISPUTED; DISPUTED → COMPLETED / CANCELLED; COMPLETED and CANCELLED are final. Anything else → 409. Every status change also uses a conditional update on the expected old status.
  - **`POST /api/contracts/:id/deliver`** `{ message? }`: the contract's freelancer only (employer 403), only while ACTIVE (409).
  - **`POST /api/contracts/:id/approve`**: the contract's employer only (freelancer 403), only while DELIVERED and not yet approved (409). It saves `approved_at`, then pays out at once and returns the contract. If the transfer fails the approval still stands (200, "Payout on hold") and the check retries.
  - **`payout.service.ts`:** `releaseContractPayment(contractId)` (one payout, safe to run twice or at the same time), `runReleaseCheck()` (pays every DELIVERED contract whose `auto_release_at` has passed or that is approved; each contract on its own, so one failure doesn't stop the others; never DISPUTED), `listMyPayouts(userId)`.
  - **Transfer:** amount `priceCents − freelancerFeeCents`, USD, destination = the freelancer's Stripe account id, `transfer_group` = the contract id (the same group as the charge, D-016). A freelancer without a Stripe account gets a `FAILED` row without a Stripe call.
  - **Env:** `AUTO_RELEASE_MINUTES` (default 10080) and `RELEASE_CHECK_CRON` (default `* * * * *` = every minute, checked with `cron.validate`).
  - **Frontend (contract page):** ACTIVE + freelancer: a "Mark as delivered" dialog with the optional message. DELIVERED + employer: the delivery message, "Approve and release $X" (confirm dialog) and "Releases automatically on <date>". DELIVERED + freelancer: "Waiting for approval, auto-release on <date>". A failed transfer: a neutral "Payout on hold" note for both. COMPLETED: "Paid out $X on <date>". The Contracts page shows DELIVERED contracts in the Active tab with a "Delivered" badge.
  - **Payouts list:** one row per contract with a transfer attempt: job, amount, date, Paid (a `SUCCEEDED` transfer) or On hold (only `FAILED` ones so far).
  - Found while building (defaults, docs silent): the deliver and approve dialogs stay **local functions in `ContractDetailPage.tsx`** (answers D-017's "revisit": they only call our API, no Stripe code, so the D-010 rule applies). `GET /api/contracts?status=` takes several statuses separated by commas (the Active tab asks for `ACTIVE,DELIVERED`). The contract response includes only the **latest** transfer try (status, amount, time; never the Stripe id), which is how the page knows "Payout on hold". `fundContractFromSession` now also goes through `changeContractStatus`.
  - Tests: Supertest with Prisma and Stripe mocked: deliver/approve roles and states, approve twice → one transfer, a failed transfer → `FAILED` and still DELIVERED, retry with the next key, DISPUTED skipped, a second run changes nothing, the payouts list and the webhook re-read.
- Why: Stripe's idempotency key plus a conditional update make "pay once" hold even when two paths run together, without locks or extra states. Moving money first and recording it second means our DB never says "paid" when Stripe didn't pay.
- Tradeoff I accept:
  - Test money must be in the platform's available balance before a payout works (a top-up or the `…0077` test card). Real charges would wait days in the pending balance.
  - The auto-release runs up to one minute late, and only while the backend runs (D-005).
  - A transfer made by Stripe whose DB write never happened (server stopped) is only picked up by the next check, and only while Stripe still remembers the key (24 hours or more).
  - Every failed retry adds a `FAILED` row (one a minute while the problem lasts).
  - One more library (`node-cron`) for a job `setInterval` could do.
- Revisit if: we run more than one backend (two schedulers would race; the key and the conditional update still keep it safe), or failed retries pile up (then back off).
- Considered on 2026-12-13 and declined by Harshal: auto-release on the contract's **due date** instead of 7 days after delivery (no setting). The problem: a late or last-minute delivery would leave the employer no time to check the work before the money goes out. Auto-release stays at delivery + `AUTO_RELEASE_MINUTES` (7 days).

## D-021: Slice 8: cancellation, refunds, disputes and the admin panel (2026-12-14)

- Problem: After funding, money can also leave escrow as a refund: the freelancer cancels, or the admin refunds after a dispute. A dispute must stop the auto-release. A cancel, a dispute, an approval and the auto-release can arrive at the same moment, and D-020's check called Stripe before saving anything, so a transfer and a refund could both happen. Refunds come only from the platform's **available** balance. A contract can be cancelled while the employer has the payment form open. The admin needs a dispute queue, lists and suspend.
- Choices made by Harshal (2026-12-14: "go with all recommended and build all in one go"):
  1. **Claim first, then pay.** Every money move first wins one conditional update in the database, and only the winner calls Stripe (with an idempotency key). The minute check finishes anything that was claimed but not done.
     - The approval already claims with `approved_at` (D-020).
     - The check now claims due auto-releases the same way: one `updateMany` sets `approved_at` on every DELIVERED contract whose time has passed, then it pays.
     - Cancel and dispute need `approved_at` empty. A cancel's claim is the change to CANCELLED. The admin's claim is the dispute's OPEN → RESOLVED.
     - Options rejected: (B) lock the contract row (`SELECT … FOR UPDATE`) during the Stripe call (a database transaction open during a network call, raw SQL, and a rewrite of D-020's payout code); (C) a time rule only (a race of a few milliseconds stays).
  2. **Cancelling before funding expires the open Checkout Session first** (`stripe.checkout.sessions.expire`), so it can't be paid any more. If Stripe says the session was paid a moment before, the contract is funded instead and the cancel answers 409. D-016's planned automatic refund of a late payment isn't needed; the log line stays. Options rejected: (B) refund a late payment automatically; (C) only log it.
  3. **Refunds keep Stripe's status.** The `REFUND` row is SUCCEEDED, or PENDING when the available balance is too low (Stripe then finishes the card refund by itself). The minute check re-reads pending refunds (`stripe.refunds.retrieve`) and retries a refused one with the next key (FAILED rows, "Refund on hold"), like payouts. Options rejected: (B) a refund webhook (locally it only works while `stripe listen` runs); (C) save it once and never update it.
  4. **Built in one go** (Harshal's choice; the plan recommended 3 parts with a test and a commit after each), then tested as a whole before one commit.
  5. **Admin lists: users and contracts only** (design.md's sidebar). Option rejected: a jobs table (spec §3.12 had one, but the admin has no action on jobs; hired jobs show in the contracts, open jobs on Find work).
- Defaults (agreed with the plan):
  - **New contract columns:** `cancelled_at` and `cancelled_by_id` (the employer, the freelancer, or the admin who refunded). The job becomes CANCELLED in the same transaction. No cancel reason (the chat exists).
  - **`POST /api/contracts/:id/cancel`:** AWAITING_FUNDING: the employer or the freelancer. ACTIVE or DELIVERED: the freelancer only (employer 403), and not after approval (409). Any other status: 409.
  - **Refund:** `stripe.refunds.create({ payment_intent: <the charge's pi_…>, metadata: { contractId } })` with the key `refund-<contractId>-<number of FAILED refund rows>`: the full price, while Stripe's processing fee stays with the platform (E8). The row's Stripe id is `re_…`, so a second copy of the same refund is refused by the unique index.
  - **`disputes` table:** `contract_id` (unique), `opened_by_id`, `reason` (20–1000, trimmed), `status` OPEN / RESOLVED, `outcome` RELEASE / REFUND, `admin_note` (optional, up to 1000), `resolved_by_id`, `resolved_at`, timestamps. Foreign keys `RESTRICT`, like payments.
  - **`POST /api/contracts/:id/dispute`** `{ reason }`: either side, while ACTIVE or DELIVERED and not approved.
  - **Admin API**, one router with `requireAuth` + `requireRole('ADMIN')`: `GET /api/admin/overview`, `GET /api/admin/disputes?status=`, `GET /api/admin/disputes/:id`, `POST /api/admin/disputes/:id/decide` `{ outcome, note? }`, `GET /api/admin/users?search=&role=&page=`, `POST /api/admin/users/:id/suspend` and `/unsuspend`, `GET /api/admin/contracts?status=&page=`. Admin answers include emails and Stripe ids (the platform's own staff).
  - **The admin's Release:** `releaseContractPayment` also pays a DISPUTED contract whose dispute was decided RELEASE (DISPUTED → COMPLETED). **The admin's Refund:** DISPUTED → CANCELLED (cancelled by the admin) in the same transaction as the decision, then the refund.
  - **The minute check** (`runReleaseCheck`, then `runRefundCheck`): claim the due auto-releases; pay every claimed payout (DELIVERED + approved, or DISPUTED + RELEASE); re-read pending refunds; refund every CANCELLED contract that has a charge and no refund that succeeded or is pending. Each contract on its own.
  - **The contract response** now includes the latest money-out try (a transfer **or** a refund: thanks to the claim, a contract never has both), the dispute and `cancelledById`.
  - **Chat:** `GET /api/messages?contractId=` also answers an admin while the contract is DISPUTED (404 otherwise). Sending, the inbox and marking read stay for the two sides (admin 403).
  - **Suspend:** `requireAuth` answers **401** for a suspended user (was 403), so an open tab logs out; login still answers 403 "This account is suspended", after the password check. Suspending closes the user's Socket.IO connections (`io.in(room).disconnectSockets(true)`). Admins can't be suspended (409). Their open jobs and pending bids stay (MVP).
  - **Frontend:**
    - Contract page: "Cancel contract" (the employer before funding; the freelancer before approval, with the refund amount in the dialog), "Open dispute" (a reason dialog with a 20–1000 counter), a Dispute card and a Cancelled card with the refund status. A failed payment confirm refetches the contract (it may have been cancelled meanwhile).
    - The Contracts page's Active tab also shows DISPUTED contracts.
    - Admin: sidebar Overview (`/dashboard`, real numbers) · Disputes · Users · Contracts. The dispute case page shows the contract, the payments, the reason, the delivery note and the chat (read-only), with Release / Refund + a note and a confirm dialog.
    - The landing page's dispute and cancel texts now match the spec (no split, no cancel requests).
  - Tests: Supertest with Prisma, Stripe and the socket mocked: every cancel, dispute and decide rule, the claim races (0 rows → 409), refund keys and pending refunds, the admin routes (403 for everyone else), suspend.
- Why: one rule ("claim, then pay") covers every money path with no locks and no new statuses, and it reuses D-020's idempotency keys, FAILED rows and minute check. Expiring the session closes the "paid after cancel" hole at its source. Reading refunds back from Stripe works without the webhook listener.
- Tradeoff I accept:
  - Once a contract is approved (by the employer or by the auto-release), nobody can cancel or dispute it, even while its payout is on hold.
  - A CANCELLED contract can wait for its money (refund pending or retried). Any check of the money must count a PENDING refund as on its way.
  - The admin's view of a disputed chat doesn't update live.
  - A suspended user's open jobs and bids stay visible.
  - A refund that Stripe refuses for good (for example, a charge already refunded by hand in the Stripe Dashboard) is retried every minute, with a FAILED row each time. Don't refund by hand.
- Revisit if: live mode (then add a refund webhook: it would also catch a refund that fails after Stripe first said it succeeded, which the minute check doesn't see because it re-reads only PENDING refunds), or the admin needs actions on jobs.

## D-022: Product wording and the "Test environment" notice (2026-12-17)

- Problem: Some text in the app (the landing FAQ and footer, the payment card, the payouts page) and in the docs did not read as a product. The repo and the app should read as a product. But the platform still runs on Stripe test keys (D-004), so a deployed site must not let anyone believe real money is held.
- Options:
  - A) Product wording everywhere, plus a notice that depends on the environment: a "Test environment" badge in the app header and the test-card hint on the payment card, shown only while the publishable key is a test key (`pk_test_`). With a live key they disappear by themselves.
  - B) Remove every notice.
  - C) Remove the notices and allow live keys.
- Chosen by Harshal: **A** (2026-12-17).
  - Landing page: the payment FAQ is now "Is my payment secure?" (card details go straight to Stripe, the money is held until approval or refund). The footer says "Payments processed by Stripe".
  - The payment card's developer message ("add a Stripe test publishable key…") became "Payments are unavailable right now"; the details go to the browser console.
  - `lib/utils.ts` has `isStripeTestMode` (from `VITE_STRIPE_PUBLISHABLE_KEY`), used by the header badge, the payment card and the hint on the payouts page.
  - Docs: the spec, the decisions and the README describe the product. Personal notes moved to `docs/learning-notes.md`, which is gitignored (local only). `handover.md` stays in git.
  - The live-key refusal (D-004) stays.
- Why: the app reads as a product, and it stays honest while it runs on test keys. The same pattern as Stripe's own Dashboard ("Test mode" only in test mode).
- Tradeoff I accept: commits pushed before 2026-12-17 still contain the old wording. A squash merge of `feature` into `main` gives `main` one clean commit.
- Rejected: B (a public site that looks real but runs on test money: a freelancer could do real work for an escrow funded with a test card). C (needs a legal and licensing check and Stripe's live-mode review first).
- Revisit if: live payments are switched on (D-004).

## D-023: The MVP ends with Slice 8 (2026-12-17)

- Problem: The plan still had a last slice (Slice 9, the old Slice 10 before D-018): automated browser tests, an admin page that checks the books, and a limit on wrong logins.
- Chosen by Harshal (2026-12-17): **drop Slice 9.** The MVP is Slices 1 to 8 plus the dashboard update. Testing stays as it is: Jest + Supertest with Prisma and Stripe mocked (D-009), the manual checklist (spec §8) and checks in the browser. Next is the deployment.
- Why: Harshal's scope decision: move on to the deployment with the product as it is.
- Tradeoff I accept: a broken page is only caught by hand. Login has no limit on wrong passwords, so someone could guess passwords. There is no books page; the admin Overview (money totals) and the Contracts page (every payment with its Stripe id) remain, and Jest covers invariant 3.
- Revisit if: the deployment (CI with GitHub Actions; a login rate limit before real users), or real users arrive.

## D-024: Deployment: Vercel + Render + Neon, free tiers, no Docker (2026-12-17, live 2026-12-18)

- Problem: Put the MVP online. The backend needs an always-on process (the minute check for auto-release, payouts and refunds, D-005, D-020) and WebSockets (chat, D-019), and must run as **one** instance (the minute check and the socket rooms live in one process). Budget: **free tiers only**.
- Options:
  - A) One Render service that also serves the built React app (same address, no CORS).
  - B) Split: the frontend on Vercel, the backend on Render, PostgreSQL on Neon.
  - C) A VPS (or AWS Lightsail / EC2) with Docker Compose (Caddy + backend + Postgres with a volume).
  - Also looked at: AWS, Azure, Google Cloud. Serverless functions can't run the minute check or Socket.IO; App Runner is closed to new customers; Cloud Run and Azure App Service need paid always-on settings; their free offers are mostly credits that expire.
- Chosen by Harshal: **B, without Docker**, all on free tiers, Stripe still in **test mode** (D-004, D-022). No CI for now (GitHub Actions was dropped from the plan).
  - Frontend: **Vercel** (root `frontend`, branch `main`). `frontend/vercel.json` sends every path to `index.html`, so a refresh on `/contracts/:id` works. `VITE_API_BASE_URL`, `VITE_SOCKET_URL` and `VITE_STRIPE_PUBLISHABLE_KEY` are set in Vercel and baked in at build time.
  - Backend: **Render** web service, free plan, Virginia, root `backend`, branch `main`. Build `npm ci --include=dev && npx prisma migrate deploy && npm run build` (the free plan has no pre-deploy step; `--include=dev` because `NODE_ENV=production` would skip TypeScript and the Prisma CLI). Start `npm start`. Health check `/api/health`.
  - Database: **Neon** free, AWS US East 1 (next to Render), the direct (not pooled) connection string with `sslmode=require`.
- Decisions inside the plan (Harshal: "go with recommended"):
  1. Render's free plan sleeps after 15 minutes without traffic and takes about a minute to wake: the frontend's axios timeout is **70 s** (was 15 s), so the first call after a sleep waits instead of failing.
  2. **CORS** with the `cors` package (already installed as a dependency of Socket.IO), for Express and Socket.IO. The only allowed origin is `FRONTEND_URL` (no new setting). No cookies are involved: the token is a header (D-003).
  3. **Two Stripe webhook secrets.** Stripe sends our events from two scopes, so the live site has two endpoints, each with its own secret: "Your account" (`checkout.session.completed`, `checkout.session.async_payment_succeeded`) → `STRIPE_WEBHOOK_SECRET`, and "Connected accounts" (`account.updated`) → the new optional `STRIPE_CONNECT_WEBHOOK_SECRET`. The webhook tries both. Locally `stripe listen` still forwards everything with one secret.
  4. **The first admin** comes from `npm run db:create-admin` (`prisma/create-admin.ts`), run from a laptop with the database URL set in that terminal only. The seed never runs on the live database (D-011).
  5. The live database **started empty**. Changed on 2026-12-18 (Harshal): demo accounts, jobs, bids and contracts in every state were added through the live API, with real Stripe sandbox payments, so the live site shows the whole product. Their password is not in git.
  6. **`main` is the live branch.** `feature` was merged into `main` with a PR; Vercel and Render deploy each push to `main`.
  - Also: `server.ts` now exits with code 1 when listening fails (it used to print "Server listening" on a busy port), so Render sees a failed start.
- Why: the frontend loads instantly from Vercel even while Render sleeps; Neon's free database doesn't expire (Render's free Postgres is deleted after 30 days); the code needs only small changes; nothing costs money.
- Tradeoff I accept:
  - The first request after 15 quiet minutes takes about a minute. While Render sleeps the minute check doesn't run, so payouts, refunds and auto-releases happen late (never lost: the check pays whatever is due when it wakes).
  - Two addresses mean CORS and two deploys to keep in step. `FRONTEND_URL` must be the Vercel production domain exactly (`https`, no slash at the end); Vercel's per-deploy preview URLs can't call the API.
  - The live site and local development share one Stripe sandbox, so Render also receives the events from local testing (harmless: no matching contract or account in Neon).
  - The live webhook endpoints use API version `2026-11-18.preview` while the library uses `2026-11-18.endive`; the fields the webhook reads are the same.
  - No CI: a broken commit on `main` is only caught by Render's build or by hand.
- Found while going live (2026-12-18): the seed once ran on Neon by mistake (its public-password accounts were live); the database was reset with `prisma migrate reset --skip-seed` and the admin created with the script. `npx prisma` run from the repo root downloads Prisma 7: always run Prisma commands in `backend/` (`npx --no-install prisma …`).
- Revisit if: real users (then a paid always-on plan, a login rate limit, refresh tokens, D-003, D-023), live payments (D-004), or more than one backend instance (D-020).
