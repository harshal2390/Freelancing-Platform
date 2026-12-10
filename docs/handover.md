# Handover (updated: 2026-12-10)

## Where we are

Slices 1 and 2 are **done and committed** on `feature` (Slice 2 = `1b1b250`: auth + refactor + design). The working tree is clean. **Next: plan Slice 3 (profiles + post/browse jobs)** in a new session. Planning comes first, with no code until Harshal says "go".

## Done

- Product spec → `docs/spec.md`. Decisions D-001 to D-011 → `docs/decisions.md`.
- **Slice 1 (done, tested by Harshal, 2026-12-09):**
  - Backend: Express 5 + TypeScript + Prisma 6, `GET /api/health`, JSON 404 / 400 / 500 errors, 3 Jest tests.
  - Frontend: Vite + React 19 + Tailwind 4, `/api` proxy to the backend. (The status page was removed in Slice 2; `GET /api/health` stays.)
  - Root: `.gitignore`, Prettier config. README "Getting started". CLAUDE.md stack, commands and folder structure.
  - Checked by Claude: backend typecheck, build and tests pass. Frontend build, lint and format pass. Live calls return 503 "database: down" (placeholder password), a JSON 404, a JSON 400 for bad JSON, and a 502 through the proxy when the backend is off → page shows "unreachable".
- **Slice 2 (done, tested and committed by Harshal as `1b1b250`):** auth (single JWT, no email, no refresh token), refactored to fewer files with axios + RTK Query + toasts, plus the new design (shadcn/ui, landing page, light/dark). Backend 24 tests pass.
  - Last fixes in this slice: Prisma `omit` hides `passwordHash` from every query (only `loginUser` asks for it, see D-011). The `toPublicUser` / `createAuthResponse` helpers were removed. `npm run db:seed` creates 3 test users (`employer@`, `freelancer@`, `admin@freelancehub.test`, password `Password123!`).
- Design plan for all pages → `docs/design.md`.

## In progress (exact next step)

Start of the next session:

1. **Plan Slice 3** (see below): Claude lists the decisions (profile and job DB design, job categories, how search works) and the files. Harshal chooses and says "go".
2. Slice rules: freeze the scope after "go", update spec/decisions before code, and finish with Harshal's checklist and a commit.

## Next up

Rules for every slice:

- Each slice runs end to end (UI → API → DB) and is testable in the browser.
- Do the slices in order. Ask before adding any new library.
- Backend layering is `route → controller → service`. Follow the naming rules in CLAUDE.md.

---

### Slice 1: Project setup + walking skeleton ✅ done

- **How I test:**
  1. Start the backend with `cd backend && npm run dev`. You should see "Server listening on http://localhost:4000".
  2. Open http://localhost:4000/api/health and see `{"status":"ok","database":"ok"}`.
  3. Start the frontend with `cd frontend && npm run dev`, open http://localhost:5173, and see two green badges.
  4. Stop the PostgreSQL service (Windows Services → `postgresql-x64-18` → Stop), then click "Check again": **Database: down** is red, API is still green. Start the service again and it goes back to green.
  5. Stop the backend (Ctrl+C) → "Check again" → **API: unreachable**.
  6. Open http://localhost:4000/api/nothing and get a JSON 404.
  7. Run `npm test` (backend, 3 pass) and `npm run build` (both folders).
  8. `git status` must **not** list `backend/.env`.

### Slice 2: Auth + design foundation ✅ done (`1b1b250`)

- **Goal:** sign up as Freelancer or Employer, log in, stay logged in after F5, log out. Plus the app's look: landing page, auth screens, app shell, dashboard, light and dark mode.
- **Built:**
  - Backend (`users` table):
    - `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`.
    - `auth.routes / controller / service / validator`, `auth.middleware` (requireAuth, requireRole).
    - 24 Jest tests.
  - Frontend:
    - axios instance (`lib/axios.ts`) used by RTK Query (`app/api.ts`). Token in localStorage, saved by a listener in `app/store.ts`.
    - Pages: `LandingPage`, `LoginPage`, `SignupPage` (split screen), `AppLayout` (role sidebar, mobile menu, user menu), `DashboardPage` (stats + getting-started checklist), 404.
    - Sonner toasts. shadcn/ui with an emerald theme, light/dark toggle.
- **How I test:**
  1. `cd backend && npm test` → 24 pass. `npm run db:seed` → test users (password `Password123!`): `employer@freelancehub.test`, `freelancer@freelancehub.test`, `admin@freelancehub.test`. Start both apps.
  2. Open http://localhost:5173 and scroll the **landing page**: hero, guarantees, how it works (switch Employers/Freelancers), escrow lifecycle, features, fees, FAQ (click to open), final call to action.
  3. Click the **moon/sun** button: the whole site switches theme. Refresh: the theme is kept with no white flash.
  4. Click **Hire talent**: signup opens with **Employer** already selected. Submit empty → field errors. Fill it in → toast "Welcome…" → dashboard.
  5. Dashboard: greeting, 4 stat cards, getting-started checklist, empty activity. The sidebar shows Employer items ("Soon" for later slices).
  6. **F5** → still logged in. Resize to mobile → the ☰ menu opens the sidebar.
  7. Avatar menu → **Log out** → toast, then `/login`. Press Back → stays on `/login`.
  8. Log in with a wrong password → red toast "Invalid email or password". Signing up again with the same email → "Email is already registered" under the email field.
  9. Sign up as a **Freelancer** (private window): freelancer sidebar and checklist.
  10. Open `/dashboard` while logged out → `/login`, then back to `/dashboard` after login. `/nope` → 404 page.
  11. Expiry: `JWT_EXPIRES_IN=1m`, restart the backend, log in, wait 2 minutes, press F5 → `/login`.

### Slice 3: Profiles + post and browse jobs

- **Goal:** freelancer and employer profiles (edit and view). An employer posts and closes jobs. A freelancer browses and searches open jobs.
- **Files likely touched:** schema (`FreelancerProfile`, `EmployerProfile`, `Job`), `profile.*` and `job.*` routes, controllers and services, frontend `ProfileEditPage`, `ProfileViewPage`, `PostJobPage`, `JobListPage`, `JobDetailPage`, `MyJobsPage`.
- **How I test:**
  - Edit a profile, refresh, and the data is still there. The wrong role gets 403.
  - Post a job, then see it as a freelancer. Search by keyword or category.
  - Close the job and it disappears from the list.
  - A past deadline or a negative budget is rejected. A freelancer calling the post-job API gets 403 (first real use of `requireRole`).

### Slice 4: Stripe Connect onboarding + webhook base + bidding

- **Goal:** a freelancer connects Stripe (Express, US test account) and gets a "Payouts ready" badge. The webhook endpoint processes each event once only. Freelancers bid (only if payouts are ready), and can edit or withdraw a bid. The employer sees all bids.
- **Decide first:** Stripe library, and installing the Stripe CLI.
- **Files likely touched:** schema (`stripeAccountId`, `payoutsReady`, `ProcessedStripeEvent`, `Bid`), `services/stripe.service.ts`, `stripe-connect.*`, `stripe-webhook.*` (raw body + signature check), `bid.*`, frontend `PayoutSettingsPage`, `BidForm`, `JobBidsPage`.
- **How I test:**
  - Finish onboarding with Stripe test data and the badge turns green.
  - Re-send an event with the Stripe CLI and it is processed once only. A fake signature gets 400.
  - A second bid on the same job is blocked. Bidding without Stripe or on a closed job is blocked.
  - Freelancer B can't see Freelancer A's bid.

### Slice 5: Accept bid → contract → fund escrow

- **Goal:** the employer accepts a bid. A contract is created as `Awaiting funding` with a fee breakdown, and the other bids become "not selected". The employer pays `price + employer fee` through Stripe and the money lands in the **platform** balance. The webhook marks the contract **Active**.
- **Decide first:** Q6 commission % (a config value until then), and Stripe Checkout or the embedded Payment Element.
- **Files likely touched:** schema (`Contract`, `Payment`), `contract.service.ts` (DB transaction), `utils/fee-calculator.util.ts` (money in cents), `payment.service.ts`, webhook handler, frontend `ContractDetailPage`, `MyContractsPage`.
- **How I test:**
  - Accept a bid and see the contract on both accounts. A second accept is blocked.
  - Pay with card `4242…` and the contract becomes Active. A declined card leaves it Awaiting funding so you can retry. The 3-D Secure card works.
  - Re-sending the webhook creates no double record. The Stripe dashboard shows the charge on the platform account.
  - Unit tests for the fee maths.

### Slice 6: Real-time chat + in-app notifications

- **Goal:** live chat inside a contract, kept forever, closed to everyone else. A notification bell with unread count, pushed live.
- **Decide first:** Socket.IO (server and client).
- **Files likely touched:** schema (`Message`, `Notification`), `sockets/index.ts` (token auth at connect, one room per contract), `message.*`, `notification.service.ts` (called from existing services), frontend `ChatPanel`, `NotificationBell`, `lib/socket.ts`.
- **How I test:**
  - In two browsers, messages appear instantly and history survives a refresh.
  - A third user can't join the room or read the history.
  - The bell count goes up on a new bid or message without a refresh. Mark as read and it goes down.

### Slice 7: Deliver → approve → payout + 7-day auto-release

- **Goal:** the freelancer delivers. The employer approves or requests changes. On approval, the platform transfers `price − freelancer fee` and the contract becomes Completed. With no response for 7 days, the payout happens automatically.
- **Files likely touched:** `contract.service.ts` (state machine), `payout.service.ts` (DB transaction + transfer with idempotency key), `jobs/scheduler.ts`, `jobs/auto-release.job.ts`, `.env.example` (delay setting), `ContractDetailPage`.
- **How I test:**
  - Approve and see the transfer on the freelancer's test account. Double approve creates one transfer only.
  - Request changes, re-deliver, approve.
  - The wrong role gets 403.
  - Set the dev delay to 2 minutes: auto-release fires once, and does nothing if you already approved.
  - Unit tests for every contract state change. The books balance.

### Slice 8: Mutual cancellation + disputes

- **Goal:** one side requests cancellation; if the other accepts, the employer gets a full refund, and if they refuse, it becomes a dispute. A dispute freezes auto-release. The two sides propose and accept release, refund or split. After the agreement window, the dispute goes to admin review.
- **Decide first:** Q4 (agreement window) and Q14 (is the employer fee refunded?).
- **Files likely touched:** schema (`CancellationRequest`, `Dispute`), `cancellation.service.ts`, `refund.service.ts`, `dispute.service.ts`, `jobs/dispute-escalation.job.ts`, frontend `DisputeDetailPage`, `ContractDetailPage`.
- **How I test:**
  - Cancel and accept: the refund appears in Stripe once only. Cancelling an unfunded contract makes no Stripe call.
  - Open a dispute and confirm there is no auto-release.
  - A 60/40 split shows both the transfer and the refund in Stripe, and the books balance.
  - After the window passes, the dispute shows "Admin review".

### Slice 9: Admin panel + job attachments + leftover timers

- **Goal:** an admin (created by a seed script) sees users, jobs, contracts and payments, decides escalated disputes, and suspends users. Jobs get file attachments. Missed-deadline refunds (Q11) and expiry of unfunded contracts (Q12).
- **Decide first:** Q11, Q12, Q15. Where uploaded files are stored, and the upload library.
- **Files likely touched:** `prisma/seed.ts`, `admin.*`, `upload.service.ts`, `jobs/*.job.ts`, frontend `pages/admin/*`, `PostJobPage`, `JobDetailPage`.
- **How I test:**
  - The admin splits a dispute and Stripe matches. A non-admin gets 403. A suspended user can't log in, and their existing token stops working at once (`requireAuth` checks the DB).
  - Upload a PDF and download it. An `.exe` or an oversized file is rejected.
  - With short dev timers, an unfunded contract expires and the job reopens.

### Slice 10: Playwright end-to-end test + books check + polish

- **Goal:** a Playwright test of the full happy path. An admin "books check" page that flags any contract where funded ≠ paid out + refunded + commission. Login rate limiting. A README demo script.
- **How I test:**
  - The Playwright test passes.
  - Change an amount by hand in the DB and the contract gets flagged.
  - 10 fast wrong logins get rate-limited.

---

## Known bugs / things I don't understand yet

- **Learning gaps from the Slice 2 quiz (2026-12-09), to review:**
  - Why login compares against a dummy hash and gives one message: to stop **user enumeration** by message or by timing.
  - The frontend expiry chain: `axiosBaseQuery` gets a 401 → `loggedOut` → listener in `store.ts` clears localStorage and the RTK cache → `ProtectedRoute` redirects to `/login`.
  - Why there's no logout API: a stateless JWT means the server stores nothing to revoke. One is needed once refresh tokens or a token blocklist exist.
- `npm audit` in the backend shows 4 "high" issues inside **Prisma 6's CLI tooling** (`effect`, `deepmerge-ts`). The fix is Prisma 7, which we chose not to use. They're not in our request code. Re-check when upgrading.
- `npm audit` also shows "moderate" issues in Jest's dev-only dependencies (`minimatch`). These are dev tools only.
- The backend uses TypeScript 5.9 because `ts-jest` doesn't support TypeScript 7 yet. The frontend uses TypeScript 7 from the Vite template.
- The frontend linter is **oxlint** (the Vite template default), not ESLint.
- Open spec questions that block slices: Q6 (Slice 5), Q4 and Q14 (Slice 8), Q11, Q12 and Q15 (Slice 9), Q7 (chat files, after the MVP).
- Auth has **no refresh token** (decision D-003). A login lasts `JWT_EXPIRES_IN` (1 day); then the user logs in again. Logout only clears the browser. Revisit before real users.
- The token lives in localStorage, so an XSS bug could steal it. Never render untrusted HTML (`dangerouslySetInnerHTML`).
- Backend tests mock Prisma (D-009), so they don't catch real SQL or constraint bugs.
- The frontend JS bundle is about 734 kB (Vite warns above 500 kB). Later: lazy-load routes so the landing page loads less code.
- The fees section on the landing page shows **example** rates (5% / 10%) because Q6 is still open. Update it when Q6 is decided.
- The oxlint "fast refresh" warnings on shadcn files and `router.tsx` are dev-only hints. Safe to ignore.
- Prisma shows an "update available → 8.x" banner. Ignore it: we stay on Prisma 6 (D-001).

## How to run and test

See README "Getting started". Short version: create the DB `freelancehub` in pgAdmin, fill in `backend/.env`, then run `npm run dev` in `backend/` and in `frontend/` (two terminals). Backend tests: `cd backend && npm test`.

## Branch / last commit

- Branch: `feature`. All slices are committed here (one or more commits per slice, no per-slice branches). `main` is untouched.
- Last commit: `1b1b250 complete basic auth setup and UI` (Slice 2).
- GitHub: `origin/feature` is still at `c6bbbe4`. Slices 1 and 2 aren't pushed yet; push when Harshal asks.
