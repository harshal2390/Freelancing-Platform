# Handover (updated: 2026-12-18)

## Where we are

Slices 1 to 8 and the dashboard update are done (the MVP, D-023), and the app is **live** (D-024, 2026-12-18): https://freelancing-platform-bay.vercel.app (frontend on Vercel), https://freelancehub-api-9tch.onrender.com (backend on Render), PostgreSQL on Neon, Stripe in test mode. All free tiers. `main` is the live branch.

- Slice 6 (real-time chat + the Messages inbox, D-019) = `5014023`. The same change also arrived as `76df3d6`; the merge `78e6bbe` joined the two.
- Slice 7 (deliver → approve → payout + auto-release, D-020) = `f11a161`. Harshal ran his own deliver → approve → paid on 2026-12-13.
- Slice 8 (cancel + refunds + disputes + admin panel, D-021) = `9fbd62a`; `ae5fffe` has Slice 8 plus the dashboard update. The merge `cc04898` joined the two.
- Product wording (2026-12-17, D-022): the app and the docs read as a product; a "Test environment" notice shows while Stripe test keys are used.
- Deployment (2026-12-17/18, D-024): `3536aa6` (the startup bug fix) and `ebec604` (CORS, the second webhook secret, the admin script, the frontend's live settings), merged into `main` (`3f10832`). The steps are in the README, "Deployment".

## Done

- Product spec → `docs/spec.md` (v2, 2026-12-10; hiring and funding details added 2026-12-11; notifications removed and chat details added 2026-12-12). Decisions D-001 to D-024 → `docs/decisions.md`.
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
  - The webhook's 400s are fixed: the Stripe CLI now runs with the sandbox key, and `STRIPE_WEBHOOK_SECRET` is the secret that this `stripe listen` prints. One onboarding then gave 6 `account.updated` events, all `[200]`, and 6 rows in `processed_stripe_events` (correct, see "Known issues").
- **Slice 5 (done, committed as `30a4cd4`, 2026-12-11):** hire → contract → fund escrow with the Stripe Payment Element (D-016). Backend 123 tests, a live run through the real API with real Stripe test payments, and a browser run (the happy path by Harshal, the other paths by Claude). Details under "Next up".
- **After Slice 5 (2026-12-11, committed as `17d2dd1`):** the Fund escrow card and Stripe's payment form moved into `features/contracts/FundEscrowCard.tsx`, with flow comments (D-017). No behaviour change.
- **Plan change (2026-12-12, D-018):** no notifications (no bell, no `Notification` table); Socket.IO is only for chat (Slice 6); Slices 8 and 9 merged, so the old Slice 10 is now Slice 9. Updated: spec, flow, design, decisions, CLAUDE.md (stack line) and this file. Committed with Slice 6.
- **Slice 6 (done, committed as `5014023`, 2026-12-13):** real-time chat on the contract page and the Messages inbox with unread counts (D-019). Details under "Next up".
- **Slice 7 (done, committed as `f11a161`, 2026-12-13):** deliver → approve → payout, auto-release, payouts list (D-020). Details under "Next up".
- **Slice 8 (done, committed as `9fbd62a`, and with the dashboard as `ae5fffe`, 2026-12-14):** cancel + refunds, disputes, the admin panel (D-021), plus the dashboard update. Details under "Next up".
- **Product wording (2026-12-17, D-022):** product wording on the landing page, the payment card, the payouts page and in the docs; added an environment-based "Test environment" notice.
- **MVP scope (2026-12-17, D-023):** the planned Slice 9 was dropped. The MVP ends with Slice 8; next is the deployment.
- **Deployment (2026-12-18, D-024):** live on Vercel + Render + Neon, free tiers, no Docker, no CI. Details under "Deployment" below.
- Design plan for all pages → `docs/design.md`.

## In progress (exact next step)

**Next (2026-12-18):** nothing is in progress. The app is live (D-024). Open choices for Harshal:

- **The live admin password is short** (the same short password as the demo accounts, Harshal's choice on 2026-12-18; not in git). Before real users: run `npm run db:create-admin` again for the admin with a long password (it updates an existing admin), and add a limit on wrong logins (D-023).
- **Check the Neon password was changed** after it showed up in a chat on 2026-12-18 (Neon → Roles → Reset password, then `DATABASE_URL` on Render).
- Not tried yet on the live site: waking Render after 15 quiet minutes (the first page should take about a minute and work).

- **4 small UI points** from the Slice 8 browser run are not fixed (wording and labels, listed under "Found out" in the Slice 8 section). Harshal decides: fix them as a separate small task, or leave them.
- **Long-word chat bug:** Harshal chose not to fix it now (2026-12-13). It stays open under "Found out" in the Slice 6 section.
- Not recorded as done yet: re-check the webhook in your own terminals. Start the listener with the **quoted** command from the README (stop an old one with Ctrl+C first), then fund "[Browser test] Two bids: hire one, the other is not selected" as `employer@` (left Awaiting funding on purpose). The listener must show `checkout.session.completed` → `[200]`.

Slice rules: freeze the scope after "go", update spec/decisions before code, and finish with Harshal's checklist and a commit.

## Next up

Rules for every slice:

- Each slice works from the UI through the API to the DB, and is testable in the browser.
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
  - Live run, with the real API, database and **Stripe test payments** (a script in Claude's temp folder, not in the repo): every check passed.
    - Hire: freelancer → 403, another employer → 404, bad id → 400. Hire → 201 with the deal copied (fee 10%). A second hire → 409. Withdrawing the hired or the rejected bid → 409. The job becomes IN_PROGRESS (hidden from others), the other bid REJECTED. No email or Stripe id in any response.
    - Access: list and detail only for the two parties (others 404, admin 403).
    - Pay: a second click gets the same session. A declined card leaves it AWAITING_FUNDING with the same session and no payment row. A paid card → the **webhook alone** made it ACTIVE (due date = funded + 7 days), one `CHARGE` row, and the PaymentIntent has `transfer_group` = the contract id. Paying again → 409.
    - The same event sent twice (`stripe events resend`) → applied once.
    - Webhook missed (listener stopped): the **re-check alone** made it ACTIVE. The late event, delivered afterwards, changed nothing (still one payment row).
    - Race: two hires and a withdraw sent at the same moment → one 201, two 409, one contract, no bid left pending.
    - Fee rounding: $300.50 → $30.05. The dev server serves every new page and both Stripe libraries load.
  - **Still not tested:** the `?payment=return` redirect. Only payment methods that leave the page use it (cards don't), so check it by hand if such a payment method is ever turned on.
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
  8. Stripe Dashboard (sandbox) → Payments: the charge for the right amount, described "Escrow: <job title>". (Claude's API test run already checked that its `transfer_group` is the contract id.)
  9. Landing page → Fees: $1,000 → $1,000 / −$100 / $900 and "No employer fee". FAQ → "How much does it cost?".
- **Found out (2026-12-11):**
  - **Webhook bug found by Harshal (2026-12-11), fixed in the docs:** the documented `stripe listen --events a,b,c` doesn't work in **PowerShell**. A bare `a,b,c` is a list there, so the CLI received one event name with spaces, warned "isn't a valid event", and forwarded nothing. Only the page's re-check funded the contract (D-016's backup path worked as designed). Fix: quote the list, `--events "a,b,c"`. Claude reproduced it in PowerShell (event created at Stripe, never forwarded, contract stayed AWAITING_FUNDING), then with the quotes: the webhook alone funded a new contract (`[200]`), and the missed event, resent, funded the first one. One payment row each. No code change was needed.
  - Stripe renamed `ui_mode: 'custom'` to `'elements'` (API `2026-11-18.endive`). The Stripe plugin's guide still says `custom`.
  - A Checkout Session needs a payer email to be paid. We send the employer's account email as `customer_email` (`.test` addresses are accepted), and it only goes to Stripe.
  - Test payments work even though the sandbox platform shows `charges_enabled: false`.
  - `stripe events resend <evt_id>` does reach `stripe listen` (checked with `checkout.session.completed`).
  - `stripe listen` sends events in the account's default API version (`2025-02-24.acacia`), while our Stripe library uses `2026-11-18.endive`. That's fine today: the webhook reads only fields that are the same in both (`payment_status`, `client_reference_id`, `payment_intent`, `amount_total`, `currency`). `stripe listen --latest` would send the newest version. For a live webhook endpoint, pick the same API version as the library.
  - Paying without a browser: Claude's API test script pays sessions the same way the Stripe CLI's own `trigger checkout.session.completed` recipe does (a `tok_visa` card on Stripe's test-only confirm endpoint). That endpoint wants the payer email on the payment method, so the script copies it from the session. This is only for tests: the app's code never does this.

### Slice 6: Real-time chat (Socket.IO, chat only, D-018, D-019) ✅ done (`5014023`)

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
- **How I test Slice 6:**
  - Run `npm run dev` in `backend/` and in `frontend/`. Use two different browsers, or one normal and one private window: tabs of the same browser share one login.
  - Window 1: `employer@`. Window 2: `freelancer@` (Asha). Both open "[E2E] Webhook check 1" (Contracts → Active tab).
  - Send from one window: it shows in the other within a second, without F5. Enter sends, Shift+Enter adds a new line. Your messages are on the right in green, theirs on the left. After F5 the history is still there.
  - Paste more than 2000 characters: the counter turns red, an error shows under the box, and Send is disabled.
  - Window 2: DevTools → Network → Offline. Send from window 1. Set window 2 back to "No throttling": the message appears within a few seconds.
  - Inbox: window 2 opens Messages in the sidebar. Send 2 messages from window 1: "[E2E] Webhook check 1" moves to the top with a green 2, without F5. Click the row: the chat opens scrolled into view; back on Messages, the badge is gone. When the last message is yours, the row says "You: …".
  - A third user (`freelancer2@`) opening the same contract URL sees "This contract doesn't exist or isn't yours.", and the chat isn't on their Messages page.
  - Log in as `admin@`: there is no Messages link, and typing `/messages` opens the dashboard.
  - Optional, read-only: in Prisma Studio set that contract's status to CANCELLED, press F5: the send box is replaced by "This contract is cancelled, so the chat is read-only.", and its inbox row says "· Cancelled". Set it back to ACTIVE afterwards.

### Slice 7: Deliver → approve → payout + auto-release (D-020) ✅ done (`f11a161`)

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
- **Found out (2026-12-13):**
  - **Claude's test backend kept running after the live run.** Stopping its background shell didn't stop the `node` process under it, so the backend with `AUTO_RELEASE_MINUTES=4` stayed on port 4000. Harshal's own test that day went through it, so its auto-release time was 4 minutes after delivery. It was approved after 1 minute and paid normally. Claude stopped that process the same day. Your own `npm run dev` uses 7 days (the default, `AUTO_RELEASE_MINUTES` isn't in `.env`).
  - Harshal looked at auto-release on the contract's due date instead, and kept delivery + 7 days (D-020).
- **How I test Slice 7 (Harshal):**
  1. In `backend/.env` set `AUTO_RELEASE_MINUTES=2` and restart the backend.
  2. As `employer@`, hire a bid and fund it. Pay with `4000 0000 0000 0077` so the money is available at once.
  3. As `freelancer@`, open the contract → "Mark as delivered" → write a message → confirm. Expect "Waiting for approval" with the auto-release time.
  4. As `employer@`: the Delivery card shows the message → "Approve and release" → confirm. Expect "Paid out $X" and the transfer in Stripe's Dashboard (Connect → the freelancer's account).
  5. Deliver another contract and don't approve. After 2 minutes (+ up to 1), refresh: COMPLETED.
  6. As `freelancer@`, open Payouts: both rows "Paid".
  7. Optional: approve a contract bigger than your available balance → "Payout on hold"; then fund another with `…0077` and watch it get paid within a minute.
  8. Set `AUTO_RELEASE_MINUTES` back to 10080 (or remove it).

### Slice 8: Cancellation + refunds + disputes + admin panel (the old Slices 8 and 9, merged by D-018; D-021) ✅ done (`9fbd62a`, with the dashboard `ae5fffe`)

- **Goal:**
  - Cancel: either side while AWAITING_FUNDING (no money moves). The freelancer while ACTIVE or DELIVERED (a full refund to the employer's card). An employer who wants out of a funded contract opens a dispute.
  - Either side opens a dispute (a reason) → DISPUTED, and the auto-release stops. The admin decides **Release** (the freelancer gets price − fee) or **Refund** (the employer gets the full price), with an optional note.
  - The admin panel: an overview with real numbers, the dispute queue and case page (with the chat, read-only), users (search, role filter, suspend and unsuspend) and contracts (status filter, every payment with its Stripe id).
- **Decided (D-021, Harshal: "go with all recommended and build all in one go"):** 1A claim first, then pay · 2A expire the open Checkout Session before an unfunded cancel · 3A keep Stripe's refund status (the minute check re-reads pending refunds and retries refused ones) · built in one go · 5A the admin lists are users + contracts only.
- **API:**
  - `POST /api/contracts/:id/cancel` and `POST /api/contracts/:id/dispute` `{ reason }` (20–1000 characters, trimmed).
  - Admin only (everyone else 403, no login 401): `GET /api/admin/overview`, `GET /api/admin/disputes?status=`, `GET /api/admin/disputes/:id`, `POST /api/admin/disputes/:id/decide` `{ outcome: "RELEASE" | "REFUND", note? }`, `GET /api/admin/users?search=&role=&page=`, `POST /api/admin/users/:id/suspend`, `POST /api/admin/users/:id/unsuspend`, `GET /api/admin/contracts?status=&page=`.
  - `GET /api/messages?contractId=` also answers the admin while that contract is DISPUTED (404 otherwise). Sending, the inbox and marking read stay for the two sides (admin 403).
  - A suspended user's token now gets **401** (was 403), so an open tab logs out. Login answers 403 "This account is suspended".
- **Files:**
  - Backend:
    - `prisma/schema.prisma` + migration `20261214071431_cancellations_and_disputes` (`contracts.cancelled_at` and `cancelled_by_id`, the `disputes` table, `REFUND` payment rows).
    - `contract.service.ts` (`changeContractStatus` with `onlyIf`, `markContractCancelled`, `closeContractCheckout`, a conditional save in `startContractCheckout`, the dispute and the latest money-out try in `contractView`) and `contract.validator / controller / routes` (cancel, dispute).
    - `payout.service.ts`, rewritten "claim first": `cancelContract`, `refundContractPayment`, `runRefundCheck`; `releaseContractPayment` also pays a dispute decided RELEASE; the check claims due auto-releases before it pays.
    - New: `dispute.service.ts`, `admin.service.ts`, `admin.controller.ts`, `admin.routes.ts`, `admin.validator.ts`.
    - `message.service / controller / routes` (the admin reads a disputed chat), `auth.middleware.ts` (401 when suspended), `lib/socket.ts` (`disconnectUser`), `routes/index.ts`, `server.ts` (one cron runs the payout check, then the refund check).
    - Tests: new `cancel.test.ts` (32), `dispute.test.ts` (32) and `admin.test.ts` (18), plus changes in the `auth`, `contract`, `message` and `payout` tests.
  - Frontend:
    - `contractsApi.ts`; `ContractDetailPage.tsx` ("Something wrong?" actions, the Cancel and Open dispute dialogs, the Dispute card, the Cancelled card, new next-step texts); `ContractListPage.tsx` (Disputed in the Active tab, refund notes in Cancelled); `FundEscrowCard.tsx` (a failed payment confirm refetches the contract: it may have been cancelled meanwhile).
    - New `features/admin/`: `adminApi.ts`, `AdminOverviewPage.tsx`, `AdminDisputesPage.tsx`, `AdminDisputePage.tsx`, `AdminUsersPage.tsx`, `AdminContractsPage.tsx`.
    - `app/api.ts` (`Admin` tag; a 401 logs out with a toast that says why), `router.tsx`, `AppLayout.tsx` (the admin sidebar), `DashboardPage.tsx` (the admin gets the overview), `LandingPage.tsx` (the dispute and cancel texts match the spec).
- **Checked by Claude (2026-12-14):**
  - Backend: 324 tests pass (12 suites), typecheck and build. Frontend: build, lint (old warnings only) and Prettier.
  - **Live API run, 187 checks, all passed.** Claude's own backend with `AUTO_RELEASE_MINUTES=3`, real Stripe test money, no `stripe listen` (a script in Claude's temp folder, not in the repo):
    - Cancel before funding: outsiders 404, admin 403, no login 401. Cancel → CANCELLED, the job CANCELLED, no payment. Afterwards cancel, fund, dispute and deliver → 409, and the chat is read-only.
    - A cancel while the payment form is open: Stripe's session is expired, and paying it is refused ("This Checkout Session is no longer active"). Paid a moment **before** the cancel: 409 "This contract was just paid, so it is funded now", and the contract is ACTIVE with its one charge. Fund and cancel at the same moment (3 times): the cancel won each time, and no payment form was sent.
    - Cancel after funding: the full price is refunded in Stripe and its `re_` id is saved. A double cancel → 200 + 409, one refund. Cancel and approve at the same moment (both orders): the money moved once each time (one refund or one transfer). An approved contract whose payout was refused can't be cancelled or disputed (409 "…its payment is on its way"); the minute check paid it. Completed → cancel and dispute 409.
    - A pending refund (Stripe's test token `tok_pendingRefund`): saved PENDING, then SUCCEEDED by the minute check. A refused refund: FAILED ("Refund on hold"), retried with the next key a minute later → SUCCEEDED, one refund in Stripe.
    - Disputes: before funding 409, outsiders 404, admin 403. A reason too short (also after trimming), too long or missing → 400. While disputed, a second dispute, deliver, approve, cancel and fund → 409. Both sides can still chat, and the admin can read it (sending, the inbox and marking read → 403). A dispute on a DELIVERED contract stopped its auto-release (still DISPUTED 75 seconds after its time).
    - Decisions: Release → COMPLETED + transfer. Refund → CANCELLED by the admin + refund, and the admin's chat view closes (404). Deciding twice, or two decisions at the same moment → 409, and the money moved once. A Release whose transfer was refused stays DISPUTED with a FAILED row until the check pays it.
    - Users: list, search (any case, name or email), role filter, no password hash, bad filters 400. Suspend → the live chat connection closes, the token gets 401, login 403, a new socket is refused. Suspending an admin → 409. Unsuspend → login works again.
    - Contracts and overview: the status filter, payments with `pi_` / `tr_` / `re_` ids, and the overview's money matches the payments table.
    - Books: every test contract adds up (cancelled + funded: refund = price; completed: transfer + fee = price; never funded: nothing moved).
  - **Browser run** (Claude in Chrome; Ravi, Asha, the admin and Leo logged in side by side), all as designed:
    - Ravi opened Stripe's form, then cancelled ("Keep the contract" first, then confirm) → Cancelled, "It was never funded, so no money moved", the chat read-only. Stripe shows that session as `expired`, with no payment.
    - Funded: Ravi sees only "Open dispute". Asha's Cancel dialog shows the refund → toast "…$140 is on its way back to Kumar Digital" → "Refunded $140". On Ravi's old page, Open dispute → toast "Only an active or delivered contract can be disputed", and the page refreshed itself.
    - A pending refund showed "Refund on its way…", then "Refunded $160" after the minute check.
    - Disputes: a reason under 20 characters → a red error and the counter. A valid one → the Disputed badge and the Dispute card. A reason with `<b>…</b>` and a line break shows as plain text everywhere.
    - Admin: the overview numbers, the queue (oldest first), the case page (read-only chat, Decide disabled until a choice, a confirm dialog with Back). Release $180 → Asha sees Completed and "Paid out $180". Refund $180 → Ravi sees "Refunded $180: Cancelled by an admin after a dispute".
    - Users: search, the role filter and its empty state, Suspend (Back first, then confirm) → Leo's next click logged him out with "This account is suspended", and his login showed the same. Unsuspend → Leo logged in and landed on the page he wanted. Leo opening `/admin/users` → `/dashboard`.
    - Contracts: the status filter and its empty state, refused tries shown as "Failed, refused try, no Stripe id", dispute links open the case, 2 pages.
- **Found out (2026-12-14):**
  - **4 small UI points, not fixed** (Harshal decides):
    1. The admin case header says "$X in escrow" even after the money left (paid out or refunded).
    2. A contract completed through a dispute shows the tracker's "Delivered" step as done, even when it was never delivered.
    3. A cancelled contract that was never funded still shows "Due: 5 days after funding".
    4. The employer's Contracts list (Cancelled tab) says "Refunded to the employer". "Refunded to you" would read better.
  - **Limitations we accept for the MVP:**
    - A refund that Stripe first reports as succeeded and that fails later (`refund.failed`; Stripe's test token `tok_refundFail`) isn't noticed: the check only re-reads PENDING refunds. A refund webhook would catch it (D-021, "revisit if live mode").
    - Don't refund a charge by hand in the Stripe Dashboard. Our refund for that contract would then be refused every minute, with a FAILED row each time. (Read from the code, not tried live.)
    - If a cancel wins against a "Fund escrow" click at the same moment, the Checkout Session made meanwhile stays open at Stripe for 24 hours. Nobody can pay it, because its secret was never sent. (Idea: expire it in that branch too.)
  - Testing refused payouts and refunds without breaking anything: the script made Stripe refuse the first try on purpose (an unrelated request sent first with the same idempotency key → 400). Those test customers were deleted afterwards.
- **How I test Slice 8 (Harshal):**
  1. Optional, to watch a dispute stop the auto-release: set `AUTO_RELEASE_MINUTES=3` in `backend/.env` and restart the backend. Run both apps and `stripe listen` (README).
  2. **Cancel before funding:** as `employer@`, hire a bid on a new job → the contract is Awaiting funding → "Something wrong?" → Cancel contract → "Keep the contract" changes nothing → Cancel again and confirm → Cancelled, "no money moved". The job is Cancelled and the chat is read-only.
  3. **Cancel while the payment form is open:** on a second contract, `employer@` clicks Fund escrow and leaves the form open. In a private window, `freelancer@` cancels it. Back in the first window, pay with `4242 4242 4242 4242` → an error toast, and the page switches to Cancelled. Stripe's Dashboard has no new payment.
  4. **The freelancer cancels a funded contract:** fund a third contract with `4000 0000 0000 0077` (the money is available at once). As `employer@` there is no Cancel button, only "Open dispute". As `freelancer@`: Cancel → the dialog shows the refund → "Refunded $X". In Stripe's Dashboard → Payments, that payment shows "Refunded".
  5. **Dispute:** fund a fourth contract with `…0077` and deliver it as `freelancer@`. Within the auto-release time, as `employer@` → Open dispute → a reason under 20 characters shows an error; a real reason → Disputed (red badge, Active tab). Wait past the auto-release time: still Disputed.
  6. **Admin:** log in as `admin@` → the Overview numbers → Disputes → Review and decide → read the chat → Release (or Refund) + a note → confirm → toast. The two sides see Completed + "Paid out" (or Cancelled + "Refunded").
  7. **Suspend:** in a private window, log in as `freelancer2@` (Leo). As `admin@`: Users → search "leo" → Suspend → confirm. In Leo's window click any link → logged out with "This account is suspended"; logging in again shows the same. Unsuspend → Leo can log in.
  8. **Contracts:** filter by status; every row shows its payments with Stripe ids.
  9. Afterwards remove `AUTO_RELEASE_MINUTES` from `.env` (back to 7 days) and restart the backend.

#### Dashboard update (2026-12-14, after Slice 8, Harshal picked option B; not committed)

- **Why:** the freelancer and employer dashboards were the Slice 2 placeholder (always 0, a checklist with "Slice 3/4/5" badges, an empty activity card).
- **Built:** `GET /api/contracts/dashboard` (employer or freelancer; admin 403). No new backend file: the route sits in `contract.routes.ts` (before `/:id`), `showDashboard` in `contract.controller.ts`, `getDashboardSummary` in `contract.service.ts` (counts with Prisma `count` / `aggregate` + one query for the open contracts), `isProfileComplete` exported from `bid.service.ts` (the same rule as bidding). Frontend: `getDashboard` in `contractsApi.ts` (refetched by the Contract, Bid, Job, Payout, Conversation and Me tags) and a rewritten `DashboardPage.tsx`.
- **Shows:** 4 linked stat cards (freelancer: active contracts, pending bids, in escrow for you = price − fee, total earned · employer: open jobs, new bids on open jobs, active contracts, in escrow = price); the checklist ticked from real data; "Needs your attention" (employer: fund, review with the auto-release time · freelancer: deliver with the due date, overdue in red · both: disputes, payouts on hold, unread messages).
- **Checked by Claude:** 5 new Jest tests (329 total), both builds, lint, Prettier. Live API against the real DB for Ravi, Asha and Leo: active count and escrow match the database; admin 403, no login 401. Chrome: Ravi (all 4 steps done, $1,130 in escrow, Fund + Review rows, 2 unread) and Leo (1 of 4 steps, all zeros, "You're all caught up").
- **How I test:** open the dashboard as `employer@` and `freelancer@`: the numbers match the Contracts, My bids and Payouts pages. Deliver or approve something in another window: the dashboard updates without F5. `freelancer2@`: profile done, Stripe not done.

### Deployment (D-024) ✅ live 2026-12-18

- **Where:** frontend https://freelancing-platform-bay.vercel.app (Vercel), backend https://freelancehub-api-9tch.onrender.com (Render, free, Virginia), PostgreSQL on Neon (free, AWS US East 1), Stripe sandbox "project sandbox" (test mode). Vercel and Render deploy every push to `main`. Setup steps: README, "Deployment".
- **Code changes:** `server.ts` exits with code 1 when `listen` fails (`3536aa6`). Then (`ebec604`): CORS for `FRONTEND_URL` in `app.ts` and `lib/socket.ts` (the `cors` package); the optional `STRIPE_CONNECT_WEBHOOK_SECRET`, tried after `STRIPE_WEBHOOK_SECRET` in `verifyStripeEvent` (`stripe.service.ts`); `prisma/create-admin.ts` + `npm run db:create-admin`; `engines` (Node 22+); the frontend's `VITE_SOCKET_URL`, a 70 s axios timeout and `frontend/vercel.json`. Backend tests: 333 (4 new: the second secret accepted, an unknown secret refused, CORS for our site and not for another).
- **Stripe:** two webhook endpoints to `/api/stripe/webhook`: "Your account" (`checkout.session.completed`, `checkout.session.async_payment_succeeded`) and "Connected accounts" (`account.updated`), each with its own secret on Render. API version `2026-11-18.preview` (the library uses `.endive`; the fields we read are the same). Local development still uses one `stripe listen` secret.
- **Live check (2026-12-18, Claude, Harshal watching in Chrome):** health, CORS from the Vercel domain, a refresh on `/contracts/abc`, the seed admin refused. Stripe onboarding (Harshal) → Payouts ready, 6 `account.updated` delivered to endpoint 2 with nothing left to retry. Bid → hire → payment with `…0077` (Harshal) → ACTIVE, `checkout.session.completed` delivered to endpoint 1. A chat message reached the other side's open page without a refresh (the socket works across the two domains). Deliver → approve → COMPLETED and a $225 Stripe transfer. Access: 403 / 401 / 403. No console errors. Not triggerable with cards: `async_payment_succeeded` (bank payments only; same code as `completed`).
- **Demo data on the live site (2026-12-18, Harshal's request; D-024 pick 5 changed):** created through the live API by a script in Claude's temp folder (not in the repo), payments with Stripe's test token `tok_bypassPending` (the money is available at once). All accounts share one demo password, which Harshal has (not in git).
  - Employers: Ravi Kumar (Kumar Digital, `live.employer.210476@example.com`), Maya Chen (Northwind Labs, `maya.chen@example.com`), Daniel Ortiz (Brightpath Health, `daniel.ortiz@example.com`). Freelancers: Asha Patel (`live.freelancer.210476@example.com`) and Leo Martins (`leo.martins@example.com`), both with Stripe connected; Priya Shah (`priya.shah@example.com`, complete profile, no Stripe: she sees the "connect Stripe to bid" checklist). Admin: `admin@mail.com`.
  - 6 open jobs with 4 pending bids, and "not selected" bids on the hired jobs.
  - Contracts: 2 COMPLETED ($250 Ravi↔Asha, $600 Maya↔Leo), ACTIVE with chat ($800 Daniel↔Asha), DELIVERED waiting for approval ($450 Maya↔Asha; it auto-releases on 2026-12-25), DISPUTED in the admin queue ($350 Ravi↔Leo), AWAITING_FUNDING ($300 Daniel↔Leo), CANCELLED by the freelancer and refunded ($200 Ravi↔Asha).
  - Admin overview after it: $1,600 in escrow, $765 paid out, $200 refunded, $85 fees, 1 open dispute. The books add up.
- **Found out (2026-12-18):**
  - `npx prisma …` from the repo root downloads Prisma 7 and can't find the schema. Run Prisma in `backend/` (`npx --no-install prisma …`).
  - The seed once ran on Neon by mistake, so its public-password accounts were live. Fixed: `npx --no-install prisma migrate reset --skip-seed --force`, then `db:create-admin`. Without `--skip-seed`, `reset` runs the seed again.
  - Stripe's API doesn't show which endpoint is "Connected accounts"; an `account.updated` with `pending_webhooks: 0` proved it. Connected-account events are listed under that account (`Stripe-Account` header), not in the platform's event list.
  - The Stripe MCP still points at the account "project", not the sandbox; checks went through Stripe's API with the sandbox key.
- Before real users: a limit on wrong logins (D-023), the refresh-token question (D-003), a long admin password, and a paid always-on plan if the sleep is a problem.

---

## Known issues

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
- **Closed in Slice 8 (2026-12-14):** the landing page's "Can a project be cancelled?" and dispute texts now match the spec (no cancel requests, no split). The Contracts page's Active tab shows DISPUTED contracts (red badge) next to DELIVERED ones. The admin's dashboard is the real overview (the old "Slice 9" checklist item is gone).
- A payment that arrives for a contract that is no longer awaiting funding is only **logged** ("refund it") in the backend terminal. Since Slice 8 it should never happen: a cancel first expires the open Checkout Session, and a payment made a moment before the cancel wins (the contract is funded and the cancel answers 409) (D-021, pick 2A). The log line stays as a safety net.
- **Test data from Claude's API test run (2026-12-11):** 3 jobs titled "[E2E] Slice 5 job A/B/C" (their titles in the database) by `employer3@`, with bids from `freelancer@` and `freelancer3@`. Contracts A ($450), B ($300.50) and C ($200, paid in Claude's browser check after the D-017 move) are ACTIVE and paid in the Stripe sandbox. Only OPEN jobs can be deleted in the app, so to remove them use Prisma Studio: payments first, then contracts, then the jobs (their bids go with them).
- **Test data from Claude's webhook check and browser test (2026-12-11), all by `employer@` with `freelancer@` (Asha) hired:** "[E2E] Webhook check 1" and "2" ($250 each) and "[Browser test] Escrow checkout page for a SaaS app" ($480) are ACTIVE and paid. "[Browser test] Two bids: hire one, the other is not selected" ($290) is AWAITING_FUNDING on purpose (step 2 of "In progress"); `freelancer3@`'s bid on it is Not selected. Remove them the same way.
- **Test data from Claude's Slice 7 live run (2026-12-13):** 3 contracts "[Claude test] C1/C2/C3" (Ravi ↔ Asha), all COMPLETED with real test transfers of $270, $720 and $900. Keep them as sample data, or ask Claude to delete the DB rows (the Stripe test transfers stay in Stripe either way).
- **Test data from Claude's Slice 8 run (2026-12-14):** 23 contracts "[Claude test] S8 …" (Ravi ↔ Asha; 5 of them "S8 UI …" from the browser run), all closed: 18 CANCELLED (12 refunded with real test refunds, 6 never funded) and 5 COMPLETED (real test transfers). 6 disputes, all decided, and 5 chat lines. No money from them is left in escrow. Leo (`freelancer2@`) was suspended and unsuspended (active again). Keep them as sample data, or ask Claude to delete the DB rows (the Stripe test objects stay in Stripe).
- **Closed (2026-12-17, `3536aa6`): the startup log could lie.** Was: `server.ts` prints "Server listening…" inside the `listen` callback, but Express 5 also calls that callback when listening **fails**, with the error (checked in Express 5.3.0's code and by a test). On a busy port, for example a second `npm run dev`, it prints "listening" and then exits quietly with code 0. Fix: in the callback, if there is an error, print it and exit with code 1. A separate small bug fix (waits for Harshal's go).
- **Small UX points from the browser test (2026-12-11), not fixed:**
  - The Contracts page always opens on "Awaiting funding", even when that tab is empty and there are Active contracts. Idea: open the first tab that has contracts, or show a count on each tab.
  - On the employer's own job page and its bids page, the sidebar highlights "Browse jobs", not "My jobs" (both URLs start with `/jobs/`).
  - **Closed (2026-12-14, after Slice 8):** the dashboard shows real numbers (see "Dashboard update" under Slice 8).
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

- Branch: `feature` for work; `main` is the live branch (Vercel and Render deploy it). `feature` was merged into `main` with PRs (#1, #2 = `3f10832`).
- Last commits on `feature`: `ebec604` (deployment setup), `3536aa6` (the startup bug fix), `7a7a05e` (docs), `1115e31` (product wording, D-022).
- Not committed yet: the 2026-12-18 docs update (D-024, README "Deployment", this file, CLAUDE.md, flow, spec).
