# Handover (updated: 2026-12-09)

## Where we are

Planning is finished. The spec ([spec.md](spec.md)) and the stack decisions ([decisions.md](decisions.md), D-001 to D-006) are written. No code exists yet. The next step is slice **S0**.

## Done

- Product spec interview → `docs/spec.md`
- Stack, DB, auth, payments and timer decisions → `docs/decisions.md`
- MVP broken into vertical slices (below)

## In progress (exact next step)

- Decide the ORM (Prisma or Drizzle), then plan slice S0.

## Next up

Rules for every slice:
- Each slice runs end to end (UI → API → DB) and can be tested by Harshal in the browser.
- Slices are done **in order**: each one depends on the ones before it.
- Any new library gets asked about first (see CLAUDE.md).
- Backend layering is `route → controller → service` (no repository layer).
- File paths below are *likely* paths and get confirmed in each slice's plan.

---

### S0: Walking skeleton
- **Goal:** the React app, the Express API and Postgres all run and talk to each other. The page shows "API: ok, DB: ok".
- **Decide first:** ORM (Prisma or Drizzle) and the frontend tooling (Vite).
- **Files likely touched:** `frontend/` (Vite + React + Tailwind setup, `src/App.tsx`), `backend/` (`src/app.ts`, `src/server.ts`, `src/routes/health.routes.ts`, `src/controllers/health.controller.ts`, DB client file, `.env.example`), first DB migration, `CLAUDE.md` (Commands section), `README.md` (how to run).
- **How I test:** start the DB, backend and frontend, then open the page and see both "ok". Stop Postgres, refresh, and see "DB: down". Run `GET /health` from a browser or curl.

### S1: Sign up, log in, log out (JWT + refresh token)
- **Goal:** a user signs up as Freelancer or Employer, logs in, stays logged in after a page refresh, and logs out.
- **Files likely touched:** DB schema (`User`, `RefreshToken`), `backend/src/routes|controllers|services/auth.*`, `backend/src/middleware/requireAuth.ts`, `frontend/src/pages/Signup.tsx`, `Login.tsx`, `frontend/src/lib/api.ts` (attaches the token and refreshes it automatically), `frontend/src/context/AuthContext.tsx`.
- **How I test:** sign up as each role and see the role shown on a "Me" page. Refresh the page and stay logged in. In dev, set the access token to expire after 1 minute: wait, click something, and it still works (the token refreshed silently). Log out, press Back, and get sent to login. A wrong password shows an error. Signing up twice with the same email shows a clear error.

### S2: Email verification
- **Goal:** new users get a verification email. Unverified users can log in but cannot post, bid or pay.
- **Decide first:** dev email inbox (Mailtrap / Ethereal / Resend test).
- **Files likely touched:** DB schema (`User.email_verified`, verification token), `services/email.service.ts`, `services/auth.service.ts`, `middleware/requireVerified.ts`, `frontend/src/pages/VerifyEmail.tsx`, a "verify your email" banner.
- **How I test:** sign up, open the dev inbox, click the link, and the banner disappears. Click the link again and see "already verified". Edit the token in the URL and see "invalid link". Use "Resend email" and get a new email.

### S3: Roles and profiles
- **Goal:** a freelancer edits and views their profile (bio, skills, rate, portfolio links, location). An employer edits and views theirs. Anyone logged in can view a profile page.
- **Files likely touched:** DB schema (`FreelancerProfile`, `EmployerProfile`), `middleware/requireRole.ts`, `routes|controllers|services/profile.*`, `frontend/src/pages/ProfileEdit.tsx`, `ProfileView.tsx`.
- **How I test:** edit and save, refresh, and the data is still there. As an employer, call the freelancer-profile edit API and get **403**. Leave required fields empty and see validation errors.

### S4: Post and browse jobs
- **Goal:** an employer posts a job (title, description, budget, deadline, category, with no attachments yet) and can close it. A freelancer browses and searches open jobs and opens one.
- **Files likely touched:** DB schema (`Job`), `routes|controllers|services/job.*`, `frontend/src/pages/PostJob.tsx`, `JobList.tsx`, `JobDetail.tsx`, `MyJobs.tsx`.
- **How I test:** post a job as an employer, then see it in the list as a freelancer. Search by keyword or category. Close the job and it disappears from the list. A freelancer can't post (403). An unverified employer can't post. A deadline in the past or a negative budget is rejected.

### S5: Freelancer connects Stripe (Express onboarding) + webhook base
- **Goal:** a freelancer clicks "Connect Stripe", finishes Stripe-hosted onboarding (test mode), and comes back with a "Payouts ready ✅" badge. This also builds the **webhook endpoint with once-only processing**, which every later payment slice reuses.
- **Decide first:** the Stripe library, and installing the Stripe CLI for local webhooks.
- **Files likely touched:** DB schema (`FreelancerProfile.stripe_account_id`, `payout_ready`, `ProcessedStripeEvent`), `services/stripe.service.ts`, `routes|controllers/stripeConnect.*`, `routes|controllers/stripeWebhook.*` (raw body, signature check), `frontend/src/pages/PayoutSettings.tsx`.
- **How I test:** with `stripe listen` forwarding to localhost, run onboarding with Stripe's test data and see the badge turn green. In the Stripe dashboard, see the connected account. Re-send the same event with the Stripe CLI and confirm the DB shows it was processed once only. Send a request with a fake signature and get 400.

### S6: Bidding
- **Goal:** a freelancer bids on an open job (price, delivery days, cover message), and can edit or withdraw the bid while the job is open. The employer sees all bids on their job.
- **Files likely touched:** DB schema (`Bid`, unique on job + freelancer), `routes|controllers|services/bid.*`, `frontend/src/components/BidForm.tsx`, `frontend/src/pages/JobBids.tsx`.
- **How I test:** bid, and see it in the employer's view. Bid twice on the same job and get an error. A freelancer **without** Stripe connected or without a verified email is blocked with a clear message. Bidding on a closed job is blocked. Withdraw, and the employer no longer sees the bid as active. Freelancer B cannot see Freelancer A's bid.

### S7: Accept bid → contract created
- **Goal:** the employer accepts one bid. A contract is created as `Awaiting funding`, the other bids become "not selected", and the job becomes "In progress". Both sides see the contract page with its **fee breakdown**.
- **Decide first:** Q6, the commission percentages. Until then, use a config value.
- **Files likely touched:** DB schema (`Contract`), `services/contract.service.ts` (one DB transaction), `services/fees.ts` (commission maths, money in cents), `routes|controllers/contract.*`, `frontend/src/pages/ContractDetail.tsx`, `MyContracts.tsx`.
- **How I test:** accept a bid and see the contract on both accounts. Other bidders see "not selected". Try to accept a second bid on the same job and get blocked. Check the fee numbers by hand. Unit tests for the fee maths, including rounding.

### S8: Employer funds the contract (escrow in)
- **Goal:** the employer pays `price + employer fee` with Stripe. Money lands in the **platform** balance. The webhook marks the contract **Active** and records a `Payment` (charge).
- **Decide first:** Stripe Checkout (hosted page, simpler) or Payment Element (embedded).
- **Files likely touched:** DB schema (`Payment`), `services/payment.service.ts`, `stripeWebhook` handler (payment succeeded or failed), `frontend` "Pay now" button and result page on `ContractDetail.tsx`.
- **How I test:** pay with `4242 4242 4242 4242` and the contract shows Active. Pay with the decline test card and it stays `Awaiting funding` so you can retry. Pay with the 3-D Secure test card and complete the challenge. Re-send the webhook and see no double record. The Stripe dashboard shows the charge on the platform account, **not** on the freelancer's.

### S9: Real-time chat inside a contract
- **Goal:** the employer and freelancer of a contract chat live. Messages are saved forever and history loads on open. Nobody else can join.
- **Decide first:** add the Socket.IO library (server and client).
- **Files likely touched:** DB schema (`Message`), `backend/src/socket/index.ts` (authenticate with the access token at connect, one room per contract), `services/message.service.ts`, `routes|controllers/message.*` (history), `frontend/src/components/ChatPanel.tsx`, `frontend/src/lib/socket.ts`.
- **How I test:** open two browsers (one normal, one private window) as employer and freelancer, and messages appear instantly both ways. Refresh and the history is still there. Log in as a third user and try to join the contract's room or fetch its history: blocked. Stop the backend and restart it, and the chat reconnects.

### S10: Deliver → approve → payout (escrow out)
- **Goal:** the freelancer marks the work delivered. The employer approves, the platform **transfers `price − freelancer fee`** to the freelancer's connected account, and the contract becomes **Completed**. "Request changes" sends the contract back to Active.
- **Files likely touched:** `services/contract.service.ts` (state machine: allowed transitions only), `services/payout.service.ts` (DB transaction + Stripe transfer with idempotency key), `Payment` records (transfer, commission), `ContractDetail.tsx` buttons.
- **How I test:** deliver, approve, and see the transfer to the freelancer's test account in the Stripe dashboard. Contract shows Completed. Double-click Approve or call the API twice and get **one** transfer only. Request changes, re-deliver, approve. The freelancer can't approve, and the employer can't deliver (403). Unit tests: every allowed and blocked state transition. Check the books balance: funded = paid out + refunded + commission.

### S11: Auto-release (scheduled check)
- **Goal:** if the employer does nothing for **7 days** after delivery, the payout happens automatically. The delay is configurable so it can be a few minutes in dev.
- **Files likely touched:** `backend/src/jobs/scheduler.ts` (runs every N minutes), `jobs/autoRelease.job.ts` (reuses `payout.service`), `Contract.auto_release_at`, `.env.example` (delay setting).
- **How I test:** set the dev delay to 2 minutes, deliver, wait, and the contract is Completed with the transfer in Stripe. Run the check twice back-to-back and get one transfer only. Approve manually before the timer fires, and the timer does nothing later.

### S12: In-app notifications
- **Goal:** a bell with an unread count and a list. Notifications are created for: new bid, bid accepted, contract funded, new message, delivered, changes requested, payment released (later also refund, cancellation, dispute).
- **Files likely touched:** DB schema (`Notification`), `services/notification.service.ts` (called from existing services), live push over the existing socket, `frontend/src/components/NotificationBell.tsx`.
- **How I test:** in two browsers, place a bid and see the employer's bell count go up without a refresh. Click a notification and go to the right page. Mark as read and the count drops. Users only see their own notifications.

### S13: Mutual cancellation → full refund
- **Goal:** either side requests cancellation. If the other accepts, the employer gets a **full refund** and the contract is Cancelled. If they refuse, a dispute starts (the dispute screen comes in S14). Before funding, cancelling is free.
- **Decide first:** Q14 (is the employer's fee also refunded? Suggested: yes).
- **Files likely touched:** DB schema (`CancellationRequest`), `services/cancellation.service.ts`, `services/refund.service.ts` (Stripe refund with idempotency key), webhook handling of refund events, `ContractDetail.tsx`.
- **How I test:** request and accept, and the refund appears in the Stripe dashboard while the contract shows Cancelled. Cancel an unfunded contract with no Stripe call. Try to cancel a Completed contract and get blocked. Accept twice and get one refund only.

### S14: Disputes (parties try to agree)
- **Goal:** either side opens a dispute on an Active or Delivered contract, which **freezes auto-release**. One side proposes release, refund or split (amounts), and the other accepts. After the agreement window, the dispute goes to admin review.
- **Decide first:** Q4, the length of the agreement window (suggested 3 days, shorter in dev).
- **Files likely touched:** DB schema (`Dispute`), `services/dispute.service.ts` (reuses payout and refund services, with split = partial transfer + partial refund), `jobs/disputeEscalation.job.ts`, `frontend/src/pages/DisputeDetail.tsx`.
- **How I test:** open a dispute on a Delivered contract, then wait past the auto-release time and confirm **no** payout. Propose a 60/40 split, accept, and check both the transfer and the refund in Stripe with the books balanced. Let the window pass and the dispute shows "Admin review". A refused cancellation from S13 now lands here.

### S15: Admin panel
- **Goal:** an admin (created by a seed script, never via signup) sees users, jobs, contracts and payments, resolves disputes in admin review (release, refund or split), and suspends users.
- **Decide first:** Q15 (what happens to active contracts when a user is suspended).
- **Files likely touched:** seed script, `middleware/requireRole.ts` (admin), `routes|controllers|services/admin.*`, `frontend/src/pages/admin/*`.
- **How I test:** log in as admin and resolve an escalated dispute with a split, then check Stripe. A non-admin calling any admin API gets 403. Suspend a user and they can no longer log in (their refresh token stops working too). Try to sign up with role=admin and get rejected.

### S16: Job attachments
- **Goal:** an employer attaches files to a job, and freelancers can download them.
- **Decide first:** where files live (local disk in dev, or a cloud store), the upload library, size and type limits.
- **Files likely touched:** DB schema (job attachments), `services/upload.service.ts`, `routes|controllers/job.*`, `PostJob.tsx`, `JobDetail.tsx`.
- **How I test:** upload a PDF and an image, then download them as a freelancer. A file that's too large or a `.exe` is rejected. A logged-out user can't download.

### S17: Leftover time rules
- **Goal:** apply the remaining timer rules: the missed-deadline refund (Q11) and expiry of unfunded contracts, which reopens the job (Q12).
- **Decide first:** Q11 and Q12.
- **Files likely touched:** `jobs/*.job.ts`, `services/contract.service.ts`, `services/refund.service.ts`.
- **How I test:** using short dev timers, let an unfunded contract expire and the job reopens with bids active again. Let a deadline pass, the employer requests a refund, and it's refunded once only.

### S18: Safety net and demo polish
- **Goal:** a Playwright test runs the whole happy path end to end. Add an admin "books check" page listing any contract where funded ≠ paid out + refunded + commission. Add login rate limiting and a README demo script.
- **Files likely touched:** `frontend/e2e/*.spec.ts` (or a root `e2e/`), `services/admin.service.ts`, auth middleware, `README.md`.
- **How I test:** run the Playwright test and see it pass. Change a payment amount by hand in the DB and the books-check page flags that contract. Try to log in wrong 10 times quickly and get rate-limited.

---

## Known bugs / things I don't understand yet

- No code yet.
- Open spec questions that block slices: Q6 (S7), Q4 (S14), Q14 (S13), Q15 (S15), Q11 and Q12 (S17), Q7 (chat files, after the MVP).

## How to run and test

- Not set up yet. Filled in during S0.

## Branch / last commit

- Branch: `main`. Last commit: `67458f9 Add README for Freelancing Platform`.
- Not committed yet: `CLAUDE.md`, `docs/`.
