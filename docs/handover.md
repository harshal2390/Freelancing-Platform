# Handover (updated: 2026-12-13)

## Where we are

Slices 1 to 5 are **done, committed and pushed** on `feature` (Slice 5 = `30a4cd4`), and so is the escrow payment-form move (D-017, `17d2dd1`). The Slice 4–5 quiz is done (2026-12-12, gaps under "Known bugs"). **Plan change (2026-12-12, D-018):** no notifications at all, Socket.IO only for chat, and Slices 8 and 9 merged, so the MVP has 9 slices. **Slice 6 (chat) is built (2026-12-12, D-019):** Part A (the live chat on the contract page) and Part B (the Messages page with unread counts) work and passed Claude's checks, including two browser runs (the second with both users side by side, 50 of 51 checks passed). **Slice 7 (deliver → approve → payout + auto-release) is built (2026-12-13, D-020)** and passed Claude's checks: 235 backend tests, builds, and a live run with real Stripe test transfers in the browser (approve → paid, payout on hold → retried → paid, auto-release). Next: Harshal's Slice 7 checklist, then commits when he asks (Slice 6 and Slice 7 are both uncommitted). Harshal's Slice 6 quiz runs in its own session (`/slice-quiz`).

## Done

- Product spec → `docs/spec.md` (v2, 2026-12-10; hiring and funding details added 2026-12-11; notifications removed and chat details added 2026-12-12). Decisions D-001 to D-020 → `docs/decisions.md`.
- **Slice 1 (done, tested by Harshal, 2026-12-09):**
  - Backend: Express 5 + TypeScript + Prisma 6, `GET /api/health`, JSON 404 / 400 / 500 errors, 3 Jest tests.
  - Frontend: Vite + React 19 + Tailwind 4, `/api` proxy to the backend. (The status page was removed in Slice 2; `GET /api/health` stays.)
  - Root: `.gitignore`, Prettier config. README "Getting started". CLAUDE.md stack, commands and folder structure.
  - Checked by Claude: backend typecheck, build and tests pass. Frontend build, lint and format pass. Live calls return 503 "database: down" (placeholder password), a JSON 404, a JSON 400 for bad JSON, and a 502 through the proxy when the backend is off → page shows "unreachable".
- **Slice 2 (done, tested and committed by Harshal as `1b1b250`):** auth (single JWT, no email, no refresh token), refactored to fewer files with axios + RTK Query + toasts, plus the new design (shadcn/ui, landing page, light/dark). Backend 24 tests pass.
  - Last fixes in this slice: Prisma `omit` hides `passwordHash` from every query (only `loginUser` asks for it, see D-011). The `toPublicUser` / `createAuthResponse` helpers were removed. `npm run db:seed` creates 3 test users (`employer@`, `freelancer@`, `admin@freelancehub.test`, password `Password123!`).
- **Slice 3 (done, committed as `775be9e`, 2026-12-10):** profiles with a photo, jobs with a cover image in a grid, Cloudinary signed uploads (D-013, D-014). Details under "Next up".
- **Slice 4 (done, committed as `c810cbd`, 2026-12-11):** Stripe Connect onboarding + webhook base, bids + bidder profiles (D-015). Backend 90 tests. Details under "Next up".
  - Found out while testing: Stripe accepts a US connected account with only the `transfers` capability (no `card_payments`). The platform sandbox is a US account in USD (checked with the API on 2026-12-11).
  - The webhook's 400s are fixed: the Stripe CLI now runs with the sandbox key, and `STRIPE_WEBHOOK_SECRET` is the secret that this `stripe listen` prints. One onboarding then gave 6 `account.updated` events, all `[200]`, and 6 rows in `processed_stripe_events` (correct, see "Known bugs").
- **Slice 5 (done, committed as `30a4cd4`, 2026-12-11):** hire → contract → fund escrow with the Stripe Payment Element (D-016). Backend 123 tests, a live end-to-end run with real Stripe test payments, and a browser run (the happy path by Harshal, the other paths by Claude). Details under "Next up".
- **After Slice 5 (2026-12-11, committed as `17d2dd1`):** the Fund escrow card and Stripe's payment form moved into `features/contracts/FundEscrowCard.tsx`, with flow comments (D-017). No behaviour change.
- **Slice 4–5 quiz (2026-12-12):** done. The gaps are under "Known bugs".
- **Plan change (2026-12-12, D-018):** no notifications (no bell, no `Notification` table); Socket.IO is only for chat (Slice 6); Slices 8 and 9 merged, so the old Slice 10 is now Slice 9. Updated: spec, flow, design, decisions, CLAUDE.md (stack line) and this file. Not committed yet.
- Design plan for all pages → `docs/design.md`.

## In progress (exact next step)

**Slice 7 is built (2026-12-13, D-020).** Harshal's picks: transfers from the platform's available balance, no `source_transaction` (1B); Stripe first with the idempotency key, then one DB transaction with a conditional update (2A); `node-cron` for the check (3B); the payouts list now (4A); the `account.updated` webhook re-reads the account (5B). Details in the Slice 7 section below.

1. **Harshal's Slice 7 checklist:** "How I test Slice 7" in the Slice 7 section. Tell Claude what you see.
2. **Commits, when Harshal asks.** Slice 6 and Slice 7 are both uncommitted. Suggested order: Slice 6 first (its files plus D-018/D-019 docs), then Slice 7. The docs (spec, decisions, flow, design, README, this file) hold both slices, so either commit them together with Slice 7, or stage the Slice 6 lines first in VS Code's Source Control.
3. **Claude's test data (your choice):** 3 contracts "[Claude test] C1/C2/C3" (Ravi ↔ Asha, all COMPLETED with real test transfers of $270, $720, $900). Keep them as demo data, or ask Claude to delete the DB rows (the Stripe test transfers stay in Stripe either way).

**Slice 6 is built (2026-12-12): Part A (live chat on the contract page) and Part B (the Messages page).** Harshal's picks (D-019): install `socket.io` + `socket.io-client` 4.8 (1), send and read over the normal API with the socket only as a "doorbell" (2A), the Messages inbox with unread counts (3A), the login check when the socket connects (4A). Harshal tried Part A and said go for Part B. Details in the Slice 6 section below.

- **Long-word bug:** Harshal chose not to fix it now (2026-12-13). It stays open under "Found out" in the Slice 6 section.
- **Harshal's Slice 6 checklist:** "How I test Slice 6" in the Slice 6 section.
- Not recorded as done yet: re-check the webhook in your own terminals. Start the listener with the **quoted** command from the README (stop an old one with Ctrl+C first), then fund "[Browser test] Two bids: hire one, the other is not selected" as `employer@` (left Awaiting funding on purpose). The listener must show `checkout.session.completed` → `[200]`.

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

### Slice 4: Stripe Connect + webhook base + bids + bidder profiles (D-015) ✅ done (`c810cbd`)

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
- **Found out (2026-12-11):**
  - Stripe accepts transfers-only for US accounts, so `card_payments` isn't needed.
  - The platform sandbox is US / USD, so D-004 holds.
  - The Stripe CLI's saved login is another account ("project", 403 "Permission denied"). So `stripe listen` runs with the sandbox key, and `.env` holds the secret that this window prints.
  - Not tried: whether `stripe events resend` reaches `stripe listen` for Connect events. The Jest duplicate test covers that logic.

### Slice 5: Hire → contract → fund escrow (D-016) ✅ done (`30a4cd4`)

- **Goal:**
  - The employer hires one bidder. A contract is created as `AWAITING_FUNDING` (a copy of price and delivery days, and the 10% freelancer fee saved at hire). The other bids become "Not selected" and the job `IN_PROGRESS`, all in one DB transaction that can't double-hire.
  - The employer pays the price on our contract page with Stripe's **Payment Element**. The money lands in the **platform** balance. The contract becomes `ACTIVE` with a due date, through the page's re-check or the webhook, whichever comes first.
  - The landing page fees show the 10% freelancer fee only.
- **Decided (D-016):** Payment Element backed by a Checkout Session (`ui_mode: 'elements'`) · ACTIVE via the re-check + the webhook (one fund function, safe to run twice) · a payments row only when Stripe confirms money moved.
- **API:**
  - `POST /api/contracts` (employer, `{ bidId }`), `GET /api/contracts?status=` (own contracts), `GET /api/contracts/:id` (its two parties only, others 404).
  - `POST /api/contracts/:id/checkout` → `{ clientSecret }` and `POST /api/contracts/:id/refresh-payment` → `{ contract }` (employer, only while AWAITING_FUNDING).
  - Webhook: `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Withdraw is now a conditional update (a hire and a withdraw can't both win).
- **Files:**
  - Backend: `prisma/schema.prisma` + migration `contracts` (`Contract`, `Payment`, 3 enums), `config/env.ts` (`PLATFORM_FEE_PERCENT`), `.env.example` (now documents the Stripe keys, `FRONTEND_URL` and the fee), `contract.routes` / `contract.controller` / `contract.service` / `contract.validator`, `routes/index.ts`, `stripe.service.ts` (checkout events, `applyEventOnce`), `bid.service.ts` (conditional withdraw, contract id on bids), `job.service.ts` (contract id on jobs), `tests/contract.test.ts` (new, 33 tests), `tests/bid.test.ts` (withdraw).
  - Frontend: `features/contracts/contractsApi.ts`, `ContractListPage.tsx`, `ContractDetailPage.tsx` (escrow tracker, Fund escrow card, payment form), `features/bids/JobBidsPage.tsx` (Hire dialog), `MyBidsPage.tsx` + `bidsApi.ts` (Open contract), `features/jobs/JobDetailPage.tsx` + `jobsApi.ts` (View contract), `app/api.ts` (`'Contract'` tag), `app/router.tsx`, `components/AppLayout.tsx` (Contracts link), `features/landing/LandingPage.tsx` (fees + the FAQ cost answer), `.env.example` (publishable key). New libraries: `@stripe/stripe-js` 10 and `@stripe/react-stripe-js` 8.
  - After the commit (D-017): the Stripe setup, `PaymentForm` and `FundEscrowCard` moved from `ContractDetailPage.tsx` into the new `features/contracts/FundEscrowCard.tsx`.
- **Checked by Claude (2026-12-11):**
  - Backend: 123 tests pass (was 90), build and typecheck pass. Frontend: build passes, lint has no new warnings, format done.
  - Live end-to-end, with the real API, database and **Stripe test payments** (a script in Claude's temp folder, not in the repo): every check passed.
    - Hire: freelancer → 403, another employer → 404, bad id → 400. Hire → 201 with the deal copied (fee 10%). A second hire → 409. Withdrawing the hired or the rejected bid → 409. The job becomes IN_PROGRESS (hidden from others), the other bid REJECTED. No email or Stripe id in any response.
    - Access: list and detail only for the two parties (others 404, admin 403).
    - Pay: a second click gets the same session. A declined card leaves it AWAITING_FUNDING with the same session and no payment row. A paid card → the **webhook alone** made it ACTIVE (due date = funded + 7 days), one `CHARGE` row, and the PaymentIntent has `transfer_group` = the contract id. Paying again → 409.
    - The same event sent twice (`stripe events resend`) → applied once.
    - Webhook missed (listener stopped): the **re-check alone** made it ACTIVE. The late event, delivered afterwards, changed nothing (still one payment row).
    - Race: two hires and a withdraw sent at the same moment → one 201, two 409, one contract, no bid left pending.
    - Fee rounding: $300.50 → $30.05. The dev server serves every new page and both Stripe libraries load.
  - **Still not tested:** the `?payment=return` redirect. Only payment methods that leave the page use it (cards don't), so it can wait for Slice 9's Playwright test (Slice 10 before D-018).
- **Checked in the browser by Claude (Claude in Chrome, 2026-12-11, Harshal watching):** a new job by `employer@`, a bid from `freelancer@` (Asha), and the paths beyond the happy path. Everything behaved as designed.
  - Bid $480 / 5 days → preview "−$48, you receive $432". Hire dialog: $480 / −$48 / $432 / 5 days after funding. "Not yet" closes it and changes nothing.
  - Fund escrow → Stripe's form (Card, Cash App Pay, Amazon Pay). Pay stays disabled until the card is complete. Dark mode while the form is open: Stripe's form turns dark at once.
  - Declined card `4000 0000 0000 0002` → toast "Your card has been declined." + red text under the card number. Still Awaiting funding, and no Stripe event (a declined card doesn't complete the session).
  - 3-D Secure card `4000 0025 0000 3155` → Stripe's test popup → **Fail** → toast "We are unable to authenticate…", still Awaiting funding → Pay again → **Complete** → "Escrow funded" → Active, due = funded + 5 days, the tracker at "In progress".
  - Webhook: the quoted `stripe listen` showed `checkout.session.completed` → `[200]`. The re-check and the webhook both ran; the DB has **one** `CHARGE` row ($480) and the event in `processed_stripe_events`.
  - Freelancer: My bids → Accepted → Open contract → "Escrow funded: start the work", "You receive $432", the client card. Employer: Contracts → Active lists it.
  - Access: `freelancer2@` opening the contract URL → "This contract doesn't exist or isn't yours." `freelancer2@` can't bid either: 403 "Connect Stripe on the Payouts page before bidding" (Slice 4 rule).
  - Two bids (`freelancer3@` $320, Asha $290) → hire Asha → Asha first with "Hired" + View contract, the other "Not selected" with no Hire button. `freelancer3@` sees it under My bids → Not selected.
  - Stripe's test-mode panel (the "stripe" button, bottom right, test mode only) shows an HTTP warning (fine on localhost; live needs HTTPS) and a tip to use Stripe's embedded form instead (we chose the Payment Element on purpose, D-016).
  - Stripe's optional "Save my information" box is **Link**: typing a phone number there creates a Link account. Leave it empty when testing.
- **Checked after the move (D-017, 2026-12-11):**
  - Build passes. Lint has no new warnings. Prettier is clean.
  - A diff with the comments removed shows only the move, the imports and `export default`.
  - Browser (Claude in Chrome), `employer3@` on "[E2E] Slice 5 job C":
    - the page loads; Fund escrow → Stripe's form; dark mode restyles it;
    - a declined card → a toast, still Awaiting funding;
    - `4242…` → "Escrow funded" → Active, due = funded + 5 days;
    - the network log showed `refresh-payment`, then the automatic `GET` of the contract (step 6);
    - Asha's view: "Escrow funded: start the work", "You receive $180".
  - DB: ACTIVE, one `CHARGE` row ($200). No `stripe listen` was running, so the page's re-check did the funding.
- **How I test (browser):** put the `pk_test_` key in `frontend/.env` (or `.env.local`) first, and run all 3 terminals (backend, frontend, `stripe listen` with the 3 events from the README).
  1. As `employer3@`: post a job. As `freelancer@` and `freelancer3@`: bid on it.
  2. `employer3@`: My jobs → View bids → **Hire** → the dialog shows what you pay, the fee, what the freelancer receives and the delivery days → Hire and continue → toast → the contract page: amber "Awaiting funding", the tracker at "Funded", the Fund escrow card.
  3. Back on the bids: the hired bid is first with "Hired" + View contract, the other shows "Not selected", and there are no Hire buttons. The job page shows View contract.
  4. As the hired freelancer: My bids → Accepted → Open contract → "Waiting for the employer to fund escrow". As the other freelancer: the Not selected tab, no contract, and the contract URL → "doesn't exist or isn't yours".
  5. Employer: **Fund escrow** → Stripe's form → card `4000 0000 0000 0002` → a "declined" toast, still Awaiting funding → card `4242 4242 4242 4242` (any future date, any CVC, any ZIP) → "Escrow funded" → Active (blue), due date = today + delivery days, the tracker at "In progress". The `stripe listen` window shows `checkout.session.completed` `[200]`.
  6. 3-D Secure, on a second contract: card `4000 0025 0000 3155` → Stripe's test popup → Complete → Active.
  7. Switch to dark mode while the form is open: Stripe's form changes too. Contracts page on both accounts: the tabs, and "Fund now" for the employer.
  8. Stripe Dashboard (sandbox) → Payments: the charge for the right amount, described "Escrow: <job title>". (The E2E run already checked through the API that its `transfer_group` is the contract id.)
  9. Landing page → Fees: $1,000 → $1,000 / −$100 / $900 and "No employer fee". FAQ → "How much does it cost?".
- **Found out (2026-12-11):**
  - **Webhook bug found by Harshal (2026-12-11), fixed in the docs:** the documented `stripe listen --events a,b,c` doesn't work in **PowerShell**. A bare `a,b,c` is a list there, so the CLI received one event name with spaces, warned "isn't a valid event", and forwarded nothing. Only the page's re-check funded the contract (D-016's backup path worked as designed). Fix: quote the list, `--events "a,b,c"`. Claude reproduced it in PowerShell (event created at Stripe, never forwarded, contract stayed AWAITING_FUNDING), then with the quotes: the webhook alone funded a new contract (`[200]`), and the missed event, resent, funded the first one. One payment row each. No code change was needed.
  - Stripe renamed `ui_mode: 'custom'` to `'elements'` (API `2026-11-18.endive`). The Stripe plugin's guide still says `custom`.
  - A Checkout Session needs a payer email to be paid. We send the employer's account email as `customer_email` (`.test` addresses are accepted), and it only goes to Stripe.
  - Test payments work even though the sandbox platform shows `charges_enabled: false`.
  - `stripe events resend <evt_id>` does reach `stripe listen` (checked with `checkout.session.completed`).
  - `stripe listen` sends events in the account's default API version (`2025-02-24.acacia`), while our Stripe library uses `2026-11-18.endive`. That's fine today: the webhook reads only fields that are the same in both (`payment_status`, `client_reference_id`, `payment_intent`, `amount_total`, `currency`). `stripe listen --latest` would send the newest version. For a live webhook endpoint, pick the same API version as the library.
  - Paying without a browser: the E2E script pays sessions the same way the Stripe CLI's own `trigger checkout.session.completed` recipe does (a `tok_visa` card on Stripe's test-only confirm endpoint). That endpoint wants the payer email on the payment method, so the script copies it from the session. This is only for tests: the app's code never does this.

### Slice 6: Real-time chat (Socket.IO, chat only, D-018, D-019): built, not committed

- **Goal:**
  - Text-only live chat inside a contract, between its employer and its freelancer, from the moment of hire (spec §3.10). Kept forever, closed to everyone else, read-only after COMPLETED or CANCELLED.
  - The Messages page (sidebar) lists your conversations with the last message and an unread count (D-010, spec §3.10).
  - No notifications (D-018).
- **Decided (D-019):** `socket.io` + `socket.io-client` 4.8.4 · send and read over REST; the socket only rings `message:new { contractId }` (no text) and the page fetches again (2A) · the Messages inbox with unread counts (3A) · the socket login check in the handshake: valid token, user exists, not suspended (4A).
- **Part A (built 2026-12-12), the live chat:**
  - Backend: the `Message` table (migration `20261212092057_messages`), `GET /api/messages?contractId=` and `POST /api/messages` (only that contract's employer and freelancer: 404 for anyone else, 409 when the contract is closed), `lib/socket.ts` (the one Socket.IO server; each user joins the room `user:<id>`), `authenticateSocket` in `auth.middleware.ts`, `server.ts` (starts it, and closes it on shutdown), `message.*` (routes, controller, service, validator), `routes/index.ts`, `tests/message.test.ts` (26 tests).
  - Frontend: `vite.config.ts` (proxy `/socket.io`, WebSockets included), `lib/socket.ts` (the one connection), `AppLayout` (connects after login; a ring makes that chat fetch again; every open chat fetches again after a (re)connect and when the browser is back online), `app/api.ts` (`Message` tag), `features/messages/messagesApi.ts` and `ChatPanel.tsx` (the "who calls whom" comment is at its top), `ContractDetailPage` (the chat replaces the placeholder).
- **Part B (built 2026-12-12), the Messages page:**
  - Backend, in `message.*`: `GET /api/messages/conversations` (every contract you're on, newest message first; a chat with no messages counts from the hire; each row has the last message and your unread count) and `POST /api/messages/read` (`{ contractId }`: marks the other person's messages read and returns how many; it works on a closed contract too, and it doesn't ring). `contract.service.ts` now exports `contractView` (a one-word change), so the inbox shows the same contract fields as the Contracts page. `tests/message.test.ts` has 35 tests now.
  - Frontend: `app/api.ts` (`Conversation` tag), `messagesApi.ts` (the 2 new endpoints), `ChatPanel` (marks the chat read while it's open and has unread messages from the other person; scrolls itself into view when the URL ends with `#chat`), `MessagesPage.tsx` (new), `router.tsx` (`/messages`, freelancer and employer only), `AppLayout` (the sidebar link is live; a ring or a reconnect also refreshes the inbox).
- **Tradeoffs we accepted (D-019):** an open chat counts as read, even in a background tab. The inbox query loads every message of your chats to pick the last one, which is fine while chats are small.
- **Checked by Claude (2026-12-12):**
  - Backend: 158 tests pass (8 suites), typecheck and build. Frontend: build, lint (only the known warnings) and format.
  - Part A live smoke test with Claude's own temporary servers, 22 checks, all passed: a socket with no token or a fake token is refused; one message reaches both employer tabs (one direct, one through the Vite proxy, which upgrades to WebSocket) and the freelancer, as `{ contractId }` only; the outsider `freelancer2@` gets no ring and a 404 when reading or sending; admin 403; no login 401; spaces only and 2001 characters give 400; the text is saved trimmed; messages come oldest first. The 2 test messages were deleted afterwards.
  - Part B smoke test against Harshal's running servers, on "[E2E] Slice 5 job A" (`employer3@` with Asha), 19 checks, all passed: the inbox lists your chats newest first, with no emails or checkout ids; each message rings both sides; the receiver sees 2 unread and the sender counts none of their own; marking read returns 2, sets `read_at`, doesn't ring, and a second call returns 0; a reply gives the other side 1 unread until they read it; an outsider gets 404 (nothing changes), admin 403, no login 401, a bad id 400.
  - Browser run in Claude in Chrome as Asha (`freelancer@`), all passed: the Messages link opens the inbox; a message from `employer3@` moved its chat to the top with a 1 badge, without a reload; a row opens the chat scrolled into view and clears the badge; spaces only and 2001 characters can't be sent (red counter, error under the box, Send disabled, Enter blocked); a message that arrives while the chat is open shows at once (line breaks kept) and is marked read; Shift+Enter adds a line, and the inbox then shows "You: …"; a cancelled contract shows "· Cancelled" in the inbox, keeps its history and shows the read-only note; a contract closed while its chat is open gives a toast and switches to read-only (nothing saved); dark mode; logged out, `/messages` goes to `/login`; admin has no Messages link and `/messages` goes to `/dashboard`; no console errors.
  - Afterwards Claude put everything back (job A is ACTIVE again with its old `updatedAt`; theme and login as before) and deleted all of Claude's test messages. The 6 messages left in the database are Harshal's.
  - Full browser run 2 (2026-12-12), both sides in the UI at once: Asha on `localhost:5173`, Ravi (`employer@`) on `employer.localhost:5173` (a second name for the same Vite server, so the browser keeps a separate login). 51 checks, 50 passed, 1 failed (the long-word bug below). New ground: the two-user happy path; trim, HTML shown as text, exactly 2000 characters, double Enter; catching up after a lost connection (simulated by disconnecting the page's socket) and after the `online` event; rings reach only the two people (admin and `freelancer2@` got none) and follow a user switch in the same tab; chat on an Awaiting-funding contract; Completed and Cancelled chats; error and loading states (simulated by failing or delaying one request in the page); the empty inbox (`freelancer2@`); phone width (a 390px frame). Contracts restored, all 17 test messages deleted, Harshal's 6 messages untouched (still unread where they were).
- **Found out (2026-12-12):**
  - Vite prints `ws proxy error: read ECONNRESET` when a socket is cut instead of closed (a killed process, a backend restart). A normal close (logout) prints nothing. Harmless dev noise.
  - Bug found in the browser run and fixed (Part A code): the contract page had 181px of empty space at the bottom. The hidden "You:" / name labels for screen readers (`sr-only`, which is `position: absolute`) escaped the chat's scroll box and stretched the page. Fix: the scroll box got `relative` (comment in `ChatPanel.tsx`).
  - In Claude's browser tool, clicking a header button sometimes jumps the page to the top. That's the tool: a normal load of `/contracts/:id#chat` scrolls to the chat.
  - **Bug (open, found in browser run 2; Harshal chose not to fix it for now, 2026-12-13):** a word longer than the chat is wide (for example a long link) doesn't wrap. The chat card and the page grow sideways (seen: 3966px, on both sides). Cause: the page grid sizes its column to the longest unbreakable piece, and `wrap-break-word` (`overflow-wrap: break-word`) doesn't count breaks inside a word for that size. Fix: `wrap-anywhere` instead of `wrap-break-word` on the bubble in `ChatPanel.tsx` (one word; Tailwind 4.3.5 has it). The inbox is fine: its preview is cut off with "…".
- **Not built (later polish):** `design.md` says the contract page splits into Chat / Details tabs on mobile. Today the chat is a card under the details on every screen size.
- **How I test Slice 6 (the checklist, now):**
  - Run `npm run dev` in `backend/` and in `frontend/`. Use two different browsers, or one normal and one private window: tabs of the same browser share one login.
  - Window 1: `employer@`. Window 2: `freelancer@` (Asha). Both open "[E2E] Webhook check 1" (Contracts → Active tab).
  - Send from one window: it shows in the other within a second, without F5. Enter sends, Shift+Enter adds a new line. Your messages are on the right in green, theirs on the left. After F5 the history is still there.
  - Paste more than 2000 characters: the counter turns red, an error shows under the box, and Send is disabled.
  - Window 2: DevTools → Network → Offline. Send from window 1. Set window 2 back to "No throttling": the message appears within a few seconds.
  - Inbox: window 2 opens Messages in the sidebar. Send 2 messages from window 1: "[E2E] Webhook check 1" moves to the top with a green 2, without F5. Click the row: the chat opens scrolled into view; back on Messages, the badge is gone. When the last message is yours, the row says "You: …".
  - A third user (`freelancer2@`) opening the same contract URL sees "This contract doesn't exist or isn't yours.", and the chat isn't on their Messages page.
  - Log in as `admin@`: there is no Messages link, and typing `/messages` opens the dashboard.
  - Optional, read-only: in Prisma Studio set that contract's status to CANCELLED, press F5: the send box is replaced by "This contract is cancelled, so the chat is read-only.", and its inbox row says "· Cancelled". Set it back to ACTIVE afterwards.

### Slice 7: Deliver → approve → payout + auto-release (D-020): built, not committed

- **Built (2026-12-13):**
  - Backend: `ALLOWED_TRANSITIONS` + `changeContractStatus` and `deliverContract` in `contract.service.ts`; new `payout.service.ts` (`approveContract`, `releaseContractPayment`, `runReleaseCheck`, `listMyPayouts`); routes `POST /contracts/:id/deliver`, `POST /contracts/:id/approve`, `GET /stripe/payouts`; `node-cron` in `server.ts`; the webhook re-reads the account (5B); env `AUTO_RELEASE_MINUTES` (10080) and `RELEASE_CHECK_CRON` (`* * * * *`); migration `20261213063952_payouts` (5 contract columns, `payments.stripe_id` nullable).
  - Frontend: deliver dialog, approve dialog, Delivery card, waiting / on hold / paid-out cards and new dates on the contract page; Delivered contracts in the Active tab; the payouts list on the Payouts page.
  - Tests: 235 backend tests (new `payout.test.ts` with 27, 36 transition pairs + deliver tests in `contract.test.ts`, the webhook re-read in `stripe.test.ts`). Frontend build, lint (old warnings only) and Prettier pass.
- **Claude's live run (2026-12-13, own servers with `AUTO_RELEASE_MINUTES=4`, Chrome with Ravi and Asha side by side):**
  - C1 $300: Asha delivered with a 2-line message containing HTML (shown as text, trimmed) → Ravi saw the review card → approved → toast "$270 sent", COMPLETED, job COMPLETED, Stripe transfer $270 with the contract's `transfer_group`.
  - C2 $800: approved with too little available balance → Stripe "insufficient available funds" → `FAILED` row, amber "Payout on hold" for both, Payouts list "On hold". After C3 was paid with card `4000 0000 0000 0077`, the check paid it at the next minute (2 `FAILED` rows, then `SUCCEEDED`).
  - C3 $1000: delivered, never approved → auto-released 13 seconds after `auto_release_at`.
  - Books: charge = transfer + fee for all three. 12 "not allowed" API checks passed (403 wrong role/admin, 404 outsider/bad id, 409 approve while active and deliver twice, 400 long or non-text message and a bad status filter, 401 no login).
  - Found and fixed during the run: a 2001-letter word made the delivery box grow wider than the dialog (now `max-w-full wrap-anywhere`, max height with scroll).
  - Not checked live: the `account.updated` re-read (needs `stripe listen`; covered by tests). Ravi's test login stays in the `employer.localhost:5173` origin (the tab closed before it was cleared; it expires in 1 day).
- **Tradeoffs to know:** test money must be in the **available** balance (pay with `…0077`); every failed retry adds a `FAILED` row (one per minute while it fails); the check runs only while the backend runs.
- **How I test Slice 7 (Harshal):**
  1. In `backend/.env` set `AUTO_RELEASE_MINUTES=2` and restart the backend.
  2. As `employer@`, hire a bid and fund it. Pay with `4000 0000 0000 0077` so the money is available at once.
  3. As `freelancer@`, open the contract → "Mark as delivered" → write a message → confirm. Expect "Waiting for approval" with the auto-release time.
  4. As `employer@`: the Delivery card shows the message → "Approve and release" → confirm. Expect "Paid out $X" and the transfer in Stripe's Dashboard (Connect → the freelancer's account).
  5. Deliver another contract and don't approve. After 2 minutes (+ up to 1), refresh: COMPLETED.
  6. As `freelancer@`, open Payouts: both rows "Paid".
  7. Optional: approve a contract bigger than your available balance → "Payout on hold"; then fund another with `…0077` and watch it get paid within a minute.
  8. Set `AUTO_RELEASE_MINUTES` back to 10080 (or remove it).

### Slice 8: Cancellation + disputes + admin panel (the old Slices 8 and 9, merged by D-018)

- **Goal:**
  - Cancel: either side while AWAITING_FUNDING (no money). The freelancer while ACTIVE or DELIVERED (full refund).
  - Either side opens a dispute (reason) → DISPUTED, and auto-release stops.
  - The admin panel: overview (counts), a dispute queue where the admin chooses **Release** or **Refund** with a note, lists of users, jobs and contracts (with their payments), suspend and unsuspend a user, and reading the chat of a disputed contract.
- **Files likely touched:** schema (`Dispute`), `contract.service.ts` (cancel), `payment.service.ts` (refund), `dispute.*` (open + admin decide), `admin.*` (lists, suspend), `message.service.ts` (the admin reads a disputed chat), frontend `ContractDetailPage` (Cancel / Open dispute), `features/admin/*` pages (overview, disputes, users, contracts), `AppLayout` (admin links).
- **How I test:**
  - Cancelling an unfunded contract makes no Stripe call, and the job becomes CANCELLED. The freelancer cancels a funded contract → the refund appears in Stripe once only. The employer can't cancel a funded contract → 403.
  - Open a dispute → no auto-release, even with the short dev delay.
  - The admin releases → transfer, COMPLETED. The admin refunds → refund, CANCELLED. A non-admin calling decide → 403. Deciding twice → 409.
  - A non-admin → 403 on every admin route.
  - Suspend a user → they can't log in, their open tab is logged out on the next request, and their live chat connection is closed. Unsuspend → login works.
  - The admin can read a disputed contract's chat, but not a non-disputed one.
- If it's too big to test in one sitting, split it again (D-007): cancel + disputes first, then the admin lists + suspend.

### Slice 9: Playwright end-to-end test + books check + polish (was Slice 10, D-018)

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
- **Learning check during Slice 4 planning (2026-12-11), to review:**
  - Q1 (why wait for the webhook instead of trusting the "payment successful" page): correct.
  - Q2 (is coming back from Stripe onboarding proof that it's finished?): half. It's not proof, but the webhook isn't the only way to know: the backend can also **ask Stripe** (`accounts.retrieve`), which is what "Check again" does.
  - Q3 (the three money moves) was skipped: **charge** (the employer's card → the platform balance; this is the escrow), **transfer** (platform → the freelancer's Stripe account, price − 10%), **payout** (Stripe → the freelancer's bank, done by Stripe).
  - Asked after testing: why 6 rows for one onboarding? Stripe sends `account.updated` for **every change** on the account, and each event has its own id. `processed_stripe_events` answers "which events did I already apply?" (one row per event: the **idempotent consumer** pattern). The current state lives in `freelancer_profiles.payouts_ready` (one row per freelancer).
- **Learning gaps from the Slice 4–5 quiz (2026-12-12), to review:**
  - The money moves (2nd time missed): the **charge** is from the employer's card, not the freelancer's. The **payout** (Stripe → the freelancer's bank) is done by Stripe.
  - "Payouts ready" (`refresh-status` + `account.updated`) is about freelancer onboarding, not about contract funding.
  - A transaction gives all-or-nothing. It does **not** stop check-then-write races under Postgres's default isolation (READ COMMITTED), but a conditional update does.
  - The page shows "Escrow funded" because of the RTK Query tag refetch, not because of `refreshPayment`'s return value.
  - Status codes (400/401/403/404/409/500) and the raw-body signature reason.
- `npm audit` in the backend shows 4 "high" issues inside **Prisma 6's CLI tooling** (`effect`, `deepmerge-ts`). The fix is Prisma 7, which we chose not to use. They're not in our request code. Re-check when upgrading.
- `npm audit` also shows "moderate" issues in Jest's dev-only dependencies (`minimatch`). These are dev tools only.
- The backend uses TypeScript 5.9 because `ts-jest` doesn't support TypeScript 7 yet. The frontend uses TypeScript 7 from the Vite template.
- The frontend linter is **oxlint** (the Vite template default), not ESLint.
- Spec v2 (2026-12-10) has **no open questions**. Q19 (file storage) = Cloudinary for images (D-014).
- Auth has **no refresh token** (decision D-003). A login lasts `JWT_EXPIRES_IN` (1 day); then the user logs in again. Logout only clears the browser. Revisit before real users.
- The token lives in localStorage, so an XSS bug could steal it. Never render untrusted HTML (`dangerouslySetInnerHTML`).
- Backend tests mock Prisma (D-009), so they don't catch real SQL or constraint bugs.
- The frontend JS bundle is about 860 kB (2026-12-11, after the Stripe libraries; Vite warns above 500 kB). Later: lazy-load routes so the landing page loads less code.
- `FieldError` (the red text under an input) is copied in 3 pages: `JobFormPage`, `ProfilePage`, `JobDetailPage`. It could move to `components/shared.tsx` in a separate refactor.
- The job page's right column is no longer sticky: with the bid form it can be taller than the screen, and a sticky column would hide the "Send bid" button.
- The landing page FAQ "Can a project be cancelled?" still says one side requests and the other accepts. Spec v2 has no cancellation requests (only the freelancer cancels a funded contract). Fix it with Slice 8.
- The Contracts tabs don't show DELIVERED or DISPUTED contracts yet. Slices 7 and 8 decide where they go.
- The dashboard checklist still labels admin tools "Slice 9" (`DashboardPage.tsx`). Since D-018 that's Slice 8. That slice replaces the item anyway.
- A payment that arrives for a contract that is no longer awaiting funding is only **logged** ("refund it") in the backend terminal. Slice 8 automates refunds (D-016). It should not happen: there is only one payable session per contract.
- **Test data from Claude's E2E run (2026-12-11):** 3 jobs named "[E2E] Slice 5 job A/B/C" by `employer3@`, with bids from `freelancer@` and `freelancer3@`. Contracts A ($450), B ($300.50) and C ($200, paid in Claude's browser check after the D-017 move) are ACTIVE and paid in the Stripe sandbox. Only OPEN jobs can be deleted in the app, so to remove them use Prisma Studio: payments first, then contracts, then the jobs (their bids go with them).
- **Test data from Claude's webhook check and browser test (2026-12-11), all by `employer@` with `freelancer@` (Asha) hired:** "[E2E] Webhook check 1" and "2" ($250 each) and "[Browser test] Escrow checkout page for a SaaS app" ($480) are ACTIVE and paid. "[Browser test] Two bids: hire one, the other is not selected" ($290) is AWAITING_FUNDING on purpose (step 2 of "In progress"); `freelancer3@`'s bid on it is Not selected. Remove them the same way.
- **The startup log can lie (found 2026-12-11, not fixed yet):** `server.ts` prints "Server listening…" inside the `listen` callback, but Express 5 also calls that callback when listening **fails**, with the error (checked in Express 5.3.0's code and by a test). On a busy port, for example a second `npm run dev`, it prints "listening" and then exits quietly with code 0. Fix: in the callback, if there is an error, print it and exit with code 1. A separate small bug fix (waits for Harshal's go).
- **Small UX points from the browser test (2026-12-11), not fixed:**
  - The Contracts page always opens on "Awaiting funding", even when that tab is empty and there are Active contracts. Idea: open the first tab that has contracts, or show a count on each tab.
  - On the employer's own job page and its bids page, the sidebar highlights "Browse jobs", not "My jobs" (both URLs start with `/jobs/`).
  - The dashboard stat cards still show 0. That's planned ("Real numbers arrive with later slices", `design.md`).
- **Small points from the Slice 6 browser run 2 (2026-12-12), not fixed:**
  - If you scroll up to read old messages and a new one arrives, the list jumps to the bottom (the chat scrolls down on every new message). Idea: only scroll when you're already near the bottom.
  - A message from an earlier year shows its time without the year ("3 Jun, 09:05"), and chats are kept forever.
  - After a logout, the next login goes back to the page the previous user was on (without `#chat`). Not chat code: it's the login redirect.
  - React prints "Encountered a script tag while rendering React component" once per full page load, on every page (also `/dashboard`). It comes from the `next-themes` inline script in `ThemeProvider` (Slice 2), not from the chat. Dev-only; the theme works. Look at it in a separate task.
- In development, a duplicate Stripe event prints a red `prisma:error ... Unique constraint failed on the fields: (\`id\`)` in the backend terminal. That's expected: it's the database refusing the second copy (D-015), and our code then answers 200.
- **Closed (2026-12-13, D-020 pick 5B):** the webhook now re-reads the account from Stripe instead of trusting the event (E16). Still open: `processed_stripe_events` grows forever (a later cleanup could delete rows older than 30 days).
- `npm audit` (backend) reports high-severity advisories in `deepmerge-ts` and `effect`, pulled in by Prisma's dev tooling (`@prisma/config`). Not from `node-cron`. The suggested fix upgrades to Prisma 7 (breaking, D-001): leave it for now.

- The Stripe CLI's saved login is the account "project", not the sandbox "project sandbox", so it gets 403 "Permission denied". Run `stripe listen` with the sandbox key instead: `$env:STRIPE_API_KEY = "<STRIPE_SECRET_KEY from backend/.env>"` (it lasts for that terminal only). The Stripe MCP is also connected to "project": it can search Stripe's docs but can't see the sandbox's test data.
- The oxlint "fast refresh" warnings on shadcn files and `router.tsx` are dev-only hints. Safe to ignore.
- Prisma shows an "update available → 8.x" banner. Ignore it: we stay on Prisma 6 (D-001).

## How to run and test

See README "Getting started". Short version: create the DB `freelancehub` in pgAdmin, fill in `backend/.env` and `frontend/.env.local` (the `pk_test_` key), then run `npm run dev` in `backend/` and in `frontend/` (two terminals), plus `stripe listen --events "account.updated,checkout.session.completed,checkout.session.async_payment_succeeded" --forward-to localhost:4000/api/stripe/webhook` in a third terminal. Backend tests: `cd backend && npm test`.

## Branch / last commit

- Branch: `feature`. All slices are committed here (one or more commits per slice, no per-slice branches). `main` is untouched.
- Last commit: `17d2dd1 refactored the code` (the D-017 move + docs). Before it: `30a4cd4` (Slice 5).
- GitHub: `origin/feature` is at `17d2dd1` (pushed).
- Not committed yet: the docs update (the Slice 4–5 quiz notes and the plan change, D-018), Slice 6 (Parts A and B: code, migration, D-019) and Slice 7 (code, migration, `node-cron`, D-020).
