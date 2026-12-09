# Handover (updated: 2026-12-09)

## Where we are

Slice 1 (project setup + walking skeleton) is **done, tested by Harshal and committed** on `feature`. Next is Slice 2 (auth): planning first, no code until Harshal says "go".

## Done

- Product spec → `docs/spec.md`. Decisions D-001 to D-007 → `docs/decisions.md`.
- **Slice 1 (done, tested by Harshal, 2026-12-09):**
  - Backend: Express 5 + TypeScript + Prisma 6, `GET /api/health`, JSON 404 / 400 / 500 errors, 3 Jest tests.
  - Frontend: Vite + React 19 + Tailwind 4 status page, `/api` proxy to the backend.
  - Root: `.gitignore`, Prettier config. README "Getting started". CLAUDE.md stack, commands and folder structure.
  - Checked by Claude: backend typecheck, build and tests pass. Frontend build, lint and format pass. Live calls return 503 "database: down" (placeholder password), a JSON 404, a JSON 400 for bad JSON, and a 502 through the proxy when the backend is off → page shows "unreachable".

## In progress (exact next step)

- Plan Slice 2 (auth) and get Harshal's library choices.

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

### Slice 2: Auth (signup, login, JWT + refresh token, email verification, roles)

- **Goal:** sign up as Freelancer or Employer, verify your email, log in, stay logged in after a refresh, log out. Unverified users can't post, bid or pay.
- **Decide first:** password hashing library (bcrypt or argon2), JWT library, dev email inbox (Mailtrap / Ethereal), request validation library (zod?), where the access and refresh tokens live.
- **Files likely touched:** `prisma/schema.prisma` (`User`, `RefreshToken`, `EmailVerificationToken`), `routes|controllers|services/auth.*`, `services/email.service.ts`, `services/token.service.ts`, `middlewares/require-auth.middleware.ts`, `require-verified.middleware.ts`, `require-role.middleware.ts`, `validators/auth.validator.ts`, frontend `pages/SignupPage.tsx`, `LoginPage.tsx`, `VerifyEmailPage.tsx`, `context/AuthContext.tsx`, `api/auth.api.ts`, `http-client.ts` (automatic token refresh), React Router.
- **How I test:**
  - Sign up as each role, then refresh and stay logged in.
  - Set the access token to expire after 1 minute in dev, wait, then click something: it still works.
  - Log out, press Back, and get sent to login.
  - A duplicate email or wrong password shows a clear error.
  - The verification link works once. An edited token is rejected. "Resend" works.

### Slice 3: Profiles + post and browse jobs

- **Goal:** freelancer and employer profiles (edit and view). An employer posts and closes jobs. A freelancer browses and searches open jobs.
- **Files likely touched:** schema (`FreelancerProfile`, `EmployerProfile`, `Job`), `profile.*` and `job.*` routes, controllers and services, frontend `ProfileEditPage`, `ProfileViewPage`, `PostJobPage`, `JobListPage`, `JobDetailPage`, `MyJobsPage`.
- **How I test:**
  - Edit a profile, refresh, and the data is still there. The wrong role gets 403.
  - Post a job, then see it as a freelancer. Search by keyword or category.
  - Close the job and it disappears from the list.
  - A past deadline or a negative budget is rejected. An unverified employer is blocked.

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
  - The admin splits a dispute and Stripe matches. A non-admin gets 403. A suspended user can't log in or refresh.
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

- `npm audit` in the backend shows 4 "high" issues inside **Prisma 6's CLI tooling** (`effect`, `deepmerge-ts`). The fix is Prisma 7, which we chose not to use. They're not in our request code. Re-check when upgrading.
- `npm audit` also shows "moderate" issues in Jest's dev-only dependencies (`minimatch`). These are dev tools only.
- The backend uses TypeScript 5.9 because `ts-jest` doesn't support TypeScript 7 yet. The frontend uses TypeScript 7 from the Vite template.
- The frontend linter is **oxlint** (the Vite template default), not ESLint.
- Open spec questions that block slices: Q6 (Slice 5), Q4 and Q14 (Slice 8), Q11, Q12 and Q15 (Slice 9), Q7 (chat files, after the MVP).

## How to run and test

See README "Getting started". Short version: create the DB `freelancehub` in pgAdmin, fill in `backend/.env`, then run `npm run dev` in `backend/` and in `frontend/` (two terminals). Backend tests: `cd backend && npm test`.

## Branch / last commit

- Branch: `feature`. All slices are committed here (one or more commits per slice, no per-slice branches). `main` is untouched.
- Last commit: Slice 1, see `git log -1`.
- Note: `LICENSE` is deleted in the working tree but not committed. Harshal decides whether to restore it (`git restore LICENSE`).
