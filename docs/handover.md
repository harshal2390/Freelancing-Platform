# Handover (updated: 2026-12-11)

## Where we are

Slices 1, 2 and 3 are **done and committed** on `feature` (Slice 3 = `775be9e`: profiles with a photo, jobs with cover images in a grid, Cloudinary signed uploads). **Slice 4 is built (2026-12-11), not committed:** Stripe Connect onboarding + webhook base (Part A) and bids + bidder profiles (Part B), following D-015. Waiting for Harshal's browser test and the webhook-secret fix below.

## Done

- Product spec → `docs/spec.md` (v2, 2026-12-10). Decisions D-001 to D-013 → `docs/decisions.md`.
- **Slice 1 (done, tested by Harshal, 2026-12-09):**
  - Backend: Express 5 + TypeScript + Prisma 6, `GET /api/health`, JSON 404 / 400 / 500 errors, 3 Jest tests.
  - Frontend: Vite + React 19 + Tailwind 4, `/api` proxy to the backend. (The status page was removed in Slice 2; `GET /api/health` stays.)
  - Root: `.gitignore`, Prettier config. README "Getting started". CLAUDE.md stack, commands and folder structure.
  - Checked by Claude: backend typecheck, build and tests pass. Frontend build, lint and format pass. Live calls return 503 "database: down" (placeholder password), a JSON 404, a JSON 400 for bad JSON, and a 502 through the proxy when the backend is off → page shows "unreachable".
- **Slice 2 (done, tested and committed by Harshal as `1b1b250`):** auth (single JWT, no email, no refresh token), refactored to fewer files with axios + RTK Query + toasts, plus the new design (shadcn/ui, landing page, light/dark). Backend 24 tests pass.
  - Last fixes in this slice: Prisma `omit` hides `passwordHash` from every query (only `loginUser` asks for it, see D-011). The `toPublicUser` / `createAuthResponse` helpers were removed. `npm run db:seed` creates 3 test users (`employer@`, `freelancer@`, `admin@freelancehub.test`, password `Password123!`).
- Design plan for all pages → `docs/design.md`.

## In progress (exact next step)

Slice 4 is **built (Part A + Part B), not committed** (2026-12-11):

- **Part A (Stripe Connect):** `stripe` SDK 23.3.0, migration `20261211054635_stripe_connect`, onboarding link + re-check + webhook, Payouts page. Harshal added the test keys and tried it: `freelancer@` connected and got the green badge (through the re-check).
- **Part B (bids):** migration `20261211065216_bids`, `bid.*` files, bid count on jobs, seed user `freelancer2@` (complete profile, no Stripe). Frontend: bid card on the job page (form, your bid or checklist), My bids (`/my-bids`), Bids on a job (`/jobs/:id/bids`), bidder profile (`/freelancers/:id`).
- **Checked by Claude:** backend 90 tests pass (21 new in `tests/bid.test.ts`), build + format clean. Frontend typecheck, lint (old warnings only), build and format clean. Live API check on the real DB (port 4050): all 17 bid checks answered as planned (403 / 404 / 409, no email or Stripe fields in bidder data, bids deleted with their job). The test bids were deleted afterwards. The new pages were **not** clicked through in a browser yet.
- **Open problem: the webhook answers 400 on Harshal's machine.** All 6 `account.updated` events in the `stripe listen` window got `[400]`, and `processed_stripe_events` is empty. Cause: `STRIPE_WEBHOOK_SECRET` in `backend/.env` is not the secret that the running `stripe listen` printed. (The green badge came from the re-check, not from the webhook.)
- **Next (Harshal):**
  1. Stop the backend and run `npx prisma generate` once. After the `bids` migration, generate hit `EPERM` because the running server held Prisma's engine file. The code works, but this cleans it up.
  2. Copy the `whsec_...` that the running `stripe listen` prints ("Your webhook signing secret is ...") into `STRIPE_WEBHOOK_SECRET`, start the backend again (`tsx watch` doesn't reload `.env`), resend one event → `[200]` and one row in `processed_stripe_events`.
  3. Run the Part B "by hand" checklist below in the browser, then commit Slice 4.

Slice rules: freeze the scope after "go", update spec/decisions before code, and finish with Harshal's checklist and a commit.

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

Every slice follows spec v2 (`docs/spec.md`, D-012). File names follow CLAUDE.md: one file per feature per layer, and small helpers stay in the file that uses them.

### Slice 3: Profiles + post, edit, delete and browse jobs, with Cloudinary images (D-013, D-014) ✅ done (`775be9e`)

- **Goal:**
  - Freelancers and employers edit their own profile, including a **photo**.
  - An employer posts, edits and deletes jobs (only while OPEN), each with an optional **cover image**, and sees "My jobs".
  - Everyone logged in browses and searches open jobs in a **grid of image cards**.
- **API:**
  - `POST /api/uploads/avatar-signature` (logged in), `POST /api/uploads/job-image-signature` (employer)
  - `GET /api/auth/me` now returns the user + profile (an empty profile is created at signup)
  - `PUT /api/auth/me/freelancer-profile` (freelancer only), `PUT /api/auth/me/employer-profile` (employer only)
  - `POST /api/jobs` (employer), `GET /api/jobs?search=&category=&page=` (all roles), `GET /api/jobs/mine?status=` (employer), `GET /api/jobs/:id`
  - `PUT /api/jobs/:id` and `DELETE /api/jobs/:id` (owner, only while OPEN)
- **Files:**
  - Backend: `prisma/schema.prisma` + 2 migrations (tables; then profile defaults + backfill), `prisma/seed.ts` (3 employers, 17 jobs), `config/env.ts` + `.env.example` (Cloudinary keys), `auth.*` (profile in me + 2 update routes), `job.*` and `upload.*` (routes, controller, service), validators for profile and job, `routes/index.ts`, `middlewares/validate.middleware.ts` (`validateQuery`, `validateIdParam`), `tests/auth.test.ts` (profile tests), `tests/job.test.ts`, `tests/upload.test.ts`, `tests/setup/test-env.ts`. New library: `cloudinary`.
  - Frontend: `app/api.ts` (tags), `components/shared.tsx` (`ImageUpload`), `lib/utils.ts` (`getCloudinaryThumbnail`), `features/auth/authApi.ts` (`avatarUrl`), `features/profile/ProfilePage.tsx`, `hooks/useDebouncedValue.ts`, `features/jobs/jobsApi.ts` + `JobListPage.tsx` (grid, exports `JobCard`), `JobDetailPage.tsx`, `JobFormPage.tsx` (post + edit), `MyJobsPage.tsx`, `app/router.tsx` (small `RoleRoute`), `components/AppLayout.tsx` (links + photo), shadcn `textarea`, `select`, `tabs`, `alert-dialog`.
- **How I test:**
  - Upload a profile photo → save → F5 → it shows on the profile and in the header. A 5 MB image or a PDF → a clear error, and nothing is uploaded.
  - Post a job with a cover image → it shows in the Find work grid. A job without an image shows the category placeholder.
  - `POST /uploads/avatar-signature` without login → 401. A freelancer asking for a job-image signature → 403. The response never contains the secret. An image URL from another website → 400.
  - Profile opens in **view mode**. Edit profile (button, or the avatar menu) → save → back to view, and F5 keeps it. `PUT /auth/me/freelancer-profile` as an employer → 403.
  - Sidebar: **Log out** at the bottom. On desktop the panel button closes and opens the sidebar, and F5 keeps the choice.
  - Find work: type "react" and the results update about 0.4 s after you stop typing (no button). 16+ open jobs from 3 employers, so page 2 exists.
  - Photos and covers show the **whole image** (no zoom or crop).
  - Post a job (an empty form shows field errors) → it shows in My jobs → Open. A freelancer and another employer can see it in Find work.
  - Search by a word in the title, or by an exact skill. Filter by category. F5 keeps the filters.
  - Edit the job → the change shows. Delete it → it's gone for everyone.
  - A $0 or negative budget, or an unknown category → 400. A freelancer calling `POST /jobs` → 403. Editing another employer's job → 404. `/api/jobs/abc` → 404, not 500.

### Slice 4: Stripe Connect + webhook base + bids + bidder profiles (D-015): built, not committed yet

- **Goal:**
  - A freelancer connects Stripe (controller properties like Express, US test account) and gets a green "Payouts ready" badge. The webhook processes each event once only.
  - A freelancer with a **complete profile and payouts ready** bids. A bid can't be edited, only withdrawn (while PENDING and the job is OPEN), and there's no second bid on the same job.
  - The employer sees the bids on their job (bid count on My jobs) and opens each **bidder's profile** on its own page (only bidders').
- **Decided (D-015):** `stripe` SDK · Accounts v1 + controller properties · payouts status from both the return re-check and the webhook · bidder profile page `/freelancers/:id`.
- **API:**
  - Part A: `POST /api/stripe/onboarding-link` and `POST /api/stripe/refresh-status` (freelancer), `POST /api/stripe/webhook` (no login, raw body, signature checked).
  - Part B: `POST /api/bids` (freelancer), `GET /api/bids/mine?status=` (freelancer), `GET /api/bids?jobId=` (employer, own job), `GET /api/bids/bidders/:freelancerId` (employer, only bidders), `PATCH /api/bids/:id/withdraw` (freelancer, own bid).
- **Files:**
  - Part A backend: `prisma/schema.prisma` + migration `stripe_connect` (`stripeAccountId`, `payoutsReady`, `ProcessedStripeEvent`), `lib/stripe.ts`, `app.ts` (raw body for the webhook), `config/env.ts` + `.env.example` + `tests/setup/test-env.ts` (`STRIPE_SECRET_KEY` must start with `sk_test_`, `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL`), `stripe.routes` / `stripe.controller` / `stripe.service`, `routes/index.ts`, `tests/stripe.test.ts`, `tests/auth.test.ts` (profile can't set `payoutsReady`). New library: `stripe`.
  - Part A frontend: `features/payouts/payoutsApi.ts` + `PayoutsPage.tsx`, `features/auth/authApi.ts` (profile type), `app/router.tsx`, `components/AppLayout.tsx` (Payouts link).
  - Part B backend: schema + migration `bids` (`Bid`, `BidStatus`), `bid.routes` / `bid.controller` / `bid.service` / `bid.validator`, `routes/index.ts`, `job.service.ts` (bid count), `job.validator.ts` (export `emptyToUndefined`), `prisma/seed.ts` (`freelancer2@`: complete profile, no Stripe), `tests/bid.test.ts`.
  - Part B frontend: `features/bids/bidsApi.ts`, `MyBidsPage.tsx`, `JobBidsPage.tsx`, `features/profile/FreelancerProfilePage.tsx` + export `ProfileView` from `ProfilePage.tsx`, `JobDetailPage.tsx` (local `BidCard`, "View bids (N)"), `JobListPage.tsx` + `jobsApi.ts` (bid count), `app/api.ts` (`'Bid'` tag), `app/router.tsx`, `components/AppLayout.tsx` (My bids link).
- **How I test:**
  - Automated: valid signed webhook → 200; fake or missing signature → 400; the same event twice → applied once; the Stripe account is created only on the first click; every bid rule (403 / 404 / 409); bidder data never has the email or Stripe id; withdraw rules.
  - Part A by hand: run `stripe listen --events account.updated --forward-to localhost:4000/api/stripe/webhook` (if it says "Permission denied", the CLI login is another sandbox: add `--api-key` with the same test key as `.env`, then use the secret this window prints). As `freelancer@`: Payouts → Connect Stripe → Stripe's test values (phone `000 000 0000`, SMS code `000000`, SSN `0000` / `000000000`, birth date `01/01/1901`, address line 1 `address_full_match` + a real city/state/ZIP, bank routing `110000000`, account `000123456789`) → back on Payouts with a green badge. Resend the event (`stripe events resend <evt_id>`, maybe with `--account acct_...`) → still one row in `processed_stripe_events`. Fake signature → 400. Employer on onboarding-link → 403. Leaving onboarding half-way → "Setup not finished".
  - Part B by hand: `freelancer2@` (no Stripe) and a new freelancer (empty profile) see the checklist, not the form (API 403). `freelancer@` bids $1,000 → "You'll receive $900" → My bids → Pending; bidding again → 409. `employer@`: My jobs "1 bid" → View bids → View profile (own page, no email). `employer2@` on those bids or that profile → 404. `freelancer2@`'s My bids is empty. Withdraw → Withdrawn tab, gone from the employer's list, re-bid → 409, no edit button or API. Delete a job with a bid → its bids are gone (Prisma Studio).
- **Not sure yet (find out, don't guess):** whether Stripe accepts transfers-only for US accounts (fallback: also `card_payments`); whether `stripe events resend` reaches the `stripe listen` window for Connect events; whether Stripe lets Harshal pick United States at signup (if not, stop and revisit D-004).

### Slice 5: Accept bid → contract → fund escrow

- **Goal:**
  - The employer accepts a bid. A contract is created as `AWAITING_FUNDING` (price, 10% freelancer fee). The other bids become REJECTED, and the job becomes IN_PROGRESS, all in one DB transaction.
  - The employer pays **the price** through Stripe. The money lands in the **platform** balance. The webhook sets `ACTIVE` and the due date.
  - The landing page fee text changes to "10% freelancer fee".
- **Decide first:** Stripe Checkout or the embedded Payment Element.
- **Files likely touched:** schema (`Contract`, `Payment`), `contract.*` (the fee maths in cents lives in `contract.service.ts`), `payment.service.ts`, the webhook handler, `config/env.ts` (`PLATFORM_FEE_PERCENT`), frontend `ContractDetailPage`, `ContractListPage`, `LandingPage` (fees).
- **How I test:**
  - Accept a bid and see the contract on both accounts. A second accept is blocked.
  - Pay with card `4242…` → ACTIVE. A declined card leaves it AWAITING_FUNDING so you can retry. The 3-D Secure card works.
  - Re-sending the webhook creates no second record. The Stripe dashboard shows the charge on the platform account.
  - Unit tests for the fee maths (rounding to the cent).

### Slice 6: Real-time chat + in-app notifications

- **Goal:**
  - Text-only live chat inside a contract, kept forever, closed to everyone else, and read-only after COMPLETED or CANCELLED.
  - A notification bell with an unread count, pushed live, for the **5 triggers** in spec §3.11.
- **Decide first:** Socket.IO (server and client, a new library).
- **Files likely touched:** schema (`Message`, `Notification`), `sockets/index.ts` (token check at connect, one room per contract), `message.*`, `notification.service.ts` (called from the bid and contract services), frontend `ChatPanel`, `NotificationBell`, `lib/socket.ts`, `MessagesPage`.
- **How I test:**
  - In two browsers, messages appear instantly and the history survives a refresh. A third user can't join the room or read the history.
  - A new bid → the employer's bell goes up without a refresh. Mark as read → it goes down.

### Slice 7: Deliver → approve → payout + 7-day auto-release

- **Goal:**
  - The freelancer delivers (with an optional message). The employer **approves** (no "request changes").
  - The platform transfers `price − 10%` → the contract and the job become COMPLETED.
  - With no answer for 7 days, the payout happens automatically. A failed transfer is retried by the same scheduled check.
- **Files likely touched:** `contract.service.ts` (the allowed-transitions table), `payment.service.ts` (transfer with an idempotency key + conditional update), `jobs/scheduler.ts` (one file: auto-release + payout retry), `.env.example` (delay setting), `ContractDetailPage`.
- **How I test:**
  - Approve and see the transfer on the freelancer's test account. Approving twice creates one transfer only.
  - The wrong role → 403. Delivering twice → 409.
  - Set the dev delay to 2 minutes: auto-release fires once, and does nothing if you already approved.
  - Unit tests for every contract transition (allowed and blocked). The books balance.

### Slice 8: Cancellation + disputes (admin decides)

- **Goal:**
  - Cancel: either side while AWAITING_FUNDING (no money). The freelancer while ACTIVE or DELIVERED (full refund).
  - Either side opens a dispute (reason) → DISPUTED, and auto-release stops.
  - The admin sees a simple dispute queue and chooses **Release** or **Refund** with a note.
- **Files likely touched:** schema (`Dispute`), `contract.service.ts` (cancel), `payment.service.ts` (refund), `dispute.*` (open + admin decide), frontend `ContractDetailPage` (Cancel / Open dispute), `AdminDisputesPage`.
- **How I test:**
  - Cancelling an unfunded contract makes no Stripe call, and the job becomes CANCELLED. The freelancer cancels a funded contract → the refund appears in Stripe once only. The employer can't cancel a funded contract → 403.
  - Open a dispute → no auto-release, even with the short dev delay.
  - The admin releases → transfer, COMPLETED. The admin refunds → refund, CANCELLED. A non-admin calling decide → 403. Deciding twice → 409.

### Slice 9: Admin panel

- **Goal:** the admin overview (counts), lists of users, jobs and contracts (with their payments), suspend and unsuspend a user, and reading the chat of a disputed contract.

- **Files likely touched:** `admin.*`, `auth.middleware.ts` (no change expected), frontend `features/admin/*` pages.
- **How I test:**
  - A non-admin → 403 on every admin route.
  - Suspend a user → they can't log in, and their open tab is logged out on the next request. Unsuspend → login works.
  - The admin can read a disputed contract's chat, but not a non-disputed one.

### Slice 10: Playwright end-to-end test + books check + polish

- **Goal:** a Playwright test of the full happy path. An admin "books check" page that flags any contract that breaks invariant 3 (spec §8). Login rate limiting. A README demo script.
- **After the MVP:** deployment + CI/CD (GitHub Actions). Pick the hosting first, from the 2026-12-10 deployment notes.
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
- **Learning gaps from the Slice 3 quiz (2026-12-10), to review:**
  - Cloudinary uses a **signature** (made from the upload settings + the secret), not a pre-signed URL (that's the S3 name for a similar idea). The thumbnail helper only changes how an image is _shown_. We save the original `secure_url`.
  - The `res.cloudinary.com/<our cloud>/` check is about **which URL we store**. Without it, anyone could save a link to their own server (for example a tracking pixel that logs every viewer's IP).
  - `fetch` instead of axios: our axios interceptor **automatically adds our login token**, so axios would send it to Cloudinary.
  - Without `validateIdParam`, `/jobs/abc` → Postgres can't turn "abc" into a uuid → Prisma throws → our error handler answers **500**.
  - 404 (not 403) for someone else's job = don't reveal that it exists. 409 Conflict = the request is valid, but the job's current state doesn't allow it.
  - Check-then-write has a small gap. That's fine for jobs, but money (Slice 7) needs a one-step conditional update.
- `npm audit` in the backend shows 4 "high" issues inside **Prisma 6's CLI tooling** (`effect`, `deepmerge-ts`). The fix is Prisma 7, which we chose not to use. They're not in our request code. Re-check when upgrading.
- `npm audit` also shows "moderate" issues in Jest's dev-only dependencies (`minimatch`). These are dev tools only.
- The backend uses TypeScript 5.9 because `ts-jest` doesn't support TypeScript 7 yet. The frontend uses TypeScript 7 from the Vite template.
- The frontend linter is **oxlint** (the Vite template default), not ESLint.
- Spec v2 (2026-12-10) has **no open questions**. Q19 (file storage) = Cloudinary for images (D-014).
- Auth has **no refresh token** (decision D-003). A login lasts `JWT_EXPIRES_IN` (1 day); then the user logs in again. Logout only clears the browser. Revisit before real users.
- The token lives in localStorage, so an XSS bug could steal it. Never render untrusted HTML (`dangerouslySetInnerHTML`).
- Backend tests mock Prisma (D-009), so they don't catch real SQL or constraint bugs.
- The frontend JS bundle is about 825 kB (2026-12-11; Vite warns above 500 kB). Later: lazy-load routes so the landing page loads less code.
- `FieldError` (the red text under an input) is copied in 3 pages: `JobFormPage`, `ProfilePage`, `JobDetailPage`. It could move to `components/shared.tsx` in a separate refactor.
- The job page's right column is no longer sticky: with the bid form it can be taller than the screen, and a sticky column would hide the "Send bid" button.
- The fees section on the landing page still shows 5% employer / 10% freelancer. Spec v2 uses a **10% freelancer fee only**. Fix it in Slice 5.
- In development, a duplicate Stripe event prints a red `prisma:error ... Unique constraint failed on the fields: (\`id\`)` in the backend terminal. That's expected: it's the database refusing the second copy (D-015), and our code then answers 200.
- The oxlint "fast refresh" warnings on shadcn files and `router.tsx` are dev-only hints. Safe to ignore.
- Prisma shows an "update available → 8.x" banner. Ignore it: we stay on Prisma 6 (D-001).

## How to run and test

See README "Getting started". Short version: create the DB `freelancehub` in pgAdmin, fill in `backend/.env`, then run `npm run dev` in `backend/` and in `frontend/` (two terminals). Backend tests: `cd backend && npm test`.

## Branch / last commit

- Branch: `feature`. All slices are committed here (one or more commits per slice, no per-slice branches). `main` is untouched.
- Last commit: `775be9e complete slice 3 with profile and jobs feature`. The Slice 3 quiz notes and all of Slice 4 (docs + code) are not committed yet.
- GitHub: `origin/feature` is still at `c6bbbe4`. Slices 1 and 2 aren't pushed yet; push when Harshal asks.
