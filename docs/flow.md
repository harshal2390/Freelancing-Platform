## Big picture (3-5 lines)

FreelanceHub is an escrow freelancing platform. Employers post jobs and freelancers bid on them. The employer accepts one bid and pays the full amount up front into escrow (held by Stripe). The freelancer is paid only when the employer approves the work, or 7 days after delivery if the employer doesn't respond.

It is a React single-page app (`frontend/`, port 5173) talking to an Express JSON API (`backend/`, port 4000, under `/api`) backed by PostgreSQL through Prisma. **Built so far:** Slice 1 (setup), Slice 2 (auth + design), Slice 3 (profiles + jobs + Cloudinary images), Slice 4 (Stripe Connect onboarding + webhook base + bids, `c810cbd`) Slice 5 (hire → contract → fund escrow with the Payment Element, D-016, `30a4cd4`; the payment form moved to its own file in `17d2dd1`, D-017), Slice 6 (real-time chat with a Socket.IO "doorbell" + the Messages page, D-019, `5014023`), Slice 7 (deliver → approve → payout + auto-release, D-020, `f11a161`) and Slice 8 (cancel + refunds + disputes + admin panel, D-021, `9fbd62a`) and the dashboard update (`ae5fffe`). That completes the MVP (D-023). There are no notifications (D-018).

## Main modules (name, what it does, depends on)

**Backend (`backend/src`)**

| Module                                                                              | What it does                                                                                                                                                         | Depends on                          |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `server.ts` / `app.ts`                                                              | Starts the server / builds the Express app (JSON body, `/api` router, error handlers; no CORS needed because the Vite proxy forwards `/api`). Tests import `app.ts`. | routes, middlewares                 |
| `config/env.ts`                                                                     | Reads and checks `.env` (`DATABASE_URL`, `JWT_SECRET` ≥ 32 chars, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`). Crashes early if something is missing.                    | dotenv                              |
| `lib/prisma.ts`                                                                     | The one Prisma client. Hides `passwordHash` from every query by default (`omit`, D-011).                                                                             | config                              |
| `routes/index.ts`                                                                   | Mounts all feature routers + `GET /api/health` (checks the DB with `SELECT 1`).                                                                                      | feature routes                      |
| Auth feature: `auth.routes` → `auth.controller` → `auth.service` + `auth.validator` | Signup, login, "who am I". Routes pick middleware, controllers handle `req`/`res` only, services hold the logic, validators are zod schemas.                         | Prisma, bcryptjs, jsonwebtoken, zod |
| `middlewares/auth.middleware.ts`                                                    | `requireAuth` (checks the JWT, loads the user from the DB, a suspended user gets 401) and `requireRole('EMPLOYER')`.                                                 | auth.service                        |
| `middlewares/validate.middleware.ts`                                                | `validateBody(schema)`: runs zod, returns 400 with field errors.                                                                                                     | zod                                 |
| `middlewares/error.middleware.ts`                                                   | 404 for unknown routes. Turns any thrown error into JSON (`ApiError` → its status, anything else → 500).                                                             | `utils/ApiError.ts`                 |

**Frontend (`frontend/src`)**

| Module                                     | What it does                                                                                                                    | Depends on                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `main.tsx`                                 | Wraps the app in Redux Provider, ThemeProvider (light/dark), Router and Toaster.                                                | everything below             |
| `lib/axios.ts`                             | The one axios instance (`baseURL: /api`, adds `Authorization: Bearer <token>`), token helpers for localStorage, `toApiError`.   | axios                        |
| `app/api.ts`                               | RTK Query base API using `axiosBaseQuery`. A 401 while logged in dispatches `loggedOut` and shows why (toast).                  | lib/axios, authSlice         |
| `app/store.ts`                             | Redux store. A listener saves the token on `loggedIn`, and on `loggedOut` clears localStorage and the RTK Query cache.          | authSlice, api               |
| `app/router.tsx`                           | Routes + guards: `ProtectedRoute` (needs a token, loads `/auth/me` first) and `GuestRoute` (login/signup only when logged out). | react-router, authApi        |
| `features/auth/`                           | `authSlice` (holds the token), `authApi` (signup/login/me endpoints), `AuthLayout`, `LoginPage`, `SignupPage`.                  | api, react-hook-form, sonner |
| `features/landing/`, `features/dashboard/` | Public landing page; dashboard per role.                                                                                        | shadcn/ui                    |
| `components/`                              | `AppLayout` (sidebar per role, user menu, logout), `shared.tsx` (Logo, ThemeToggle), `ui/` (shadcn).                            | shadcn/ui, next-themes       |

**Built in Slice 3:**

- Backend: profiles live in **auth**: signup creates an empty profile, `/auth/me` returns the user + profile, and `PUT /auth/me/freelancer-profile` / `employer-profile` update it (one Prisma call that also sets `User.avatarUrl`). `job.*`: post / browse / mine / detail / edit / delete (edit and delete = find → check owner and OPEN → update/delete). `upload.*`: Cloudinary signatures. `validate.middleware` also has `validateQuery` (→ `res.locals.query`) and `validateIdParam` (a bad uuid → 404).
- Frontend: `features/profile/ProfilePage` (view mode + `?edit=true` form; data from `useGetMeQuery`, saved with the `authApi` mutations), `features/jobs/` (`JobListPage` grid + `JobCard` + 400 ms debounced search via `hooks/useDebouncedValue.ts`, `JobDetailPage`, `JobFormPage` for post and edit, `MyJobsPage`), `ImageUpload` + `showFormErrors` in `components/shared.tsx`, `RoleRoute` in `router.tsx`. `AppLayout`: avatar menu (Edit profile, Log out), Log out at the bottom of the sidebar, desktop sidebar open/close (saved in localStorage).

**Image upload flow (D-014):** `ImageUpload` → `POST /api/uploads/avatar-signature` (or `job-image-signature`) → the browser posts the file **straight to Cloudinary** with `fetch` (not axios, so our token isn't sent there) → gets `secure_url` → the form saves only that URL. The backend accepts only `https://res.cloudinary.com/<our cloud>/…` URLs.

**Built in Slice 4 (D-015):**

- Backend: `lib/stripe.ts` (the one Stripe client, like `lib/prisma.ts`), `stripe.*` (onboarding link, refresh status, webhook; `app.ts` gives the webhook path the raw body), `bid.*` (place, my bids, bids on a job, bidder profile, withdraw). `job.service` adds the bid count to every job (`_count.bids`, withdrawn bids not counted). `config/env.ts` also needs `STRIPE_SECRET_KEY` (must start with `sk_test_`), `STRIPE_WEBHOOK_SECRET` and `FRONTEND_URL`.
- Frontend: `features/payouts/` (`PayoutsPage` + `payoutsApi`), `features/bids/` (`bidsApi`, `MyBidsPage` + its exported `WithdrawBidButton`, `JobBidsPage`), `features/profile/FreelancerProfilePage` (bidder profile, reuses the exported `ProfileView`), local `BidCard` + `BidForm` in `JobDetailPage`, the bid count on `JobCard` (My jobs only). The `'Bid'` cache tag: placing or withdrawing a bid refetches every bid list on screen.

**Built in Slice 5 (D-016):**

- Backend: `contract.*` (hire, my contracts, one contract, checkout, refresh-payment) and the one fund function `fundContractFromSession` in `contract.service`, which the webhook (`stripe.service`) and the re-check both call. `bid.service` withdraws with a conditional update and adds the contract id to bids; `job.service` adds it to jobs. `config/env.ts` reads `PLATFORM_FEE_PERCENT` (default 10).
- Frontend: `features/contracts/` (`contractsApi`, `ContractListPage`, `ContractDetailPage` with the local `EscrowTracker`, and `FundEscrowCard.tsx` with the Stripe setup, `PaymentForm` and `FundEscrowCard`, D-017), the Hire dialog (`HireButton`) in `JobBidsPage`, "Open contract" in `MyBidsPage`, "View contract" in `JobDetailPage`, the `'Contract'` cache tag, the Contracts sidebar link, the landing page fees. New libraries: `@stripe/stripe-js` and `@stripe/react-stripe-js`; the publishable key is `VITE_STRIPE_PUBLISHABLE_KEY` (`pk_test_…`) in `frontend/.env.local`.

**Built in Slice 6 (D-019):**

- Backend: `lib/socket.ts` (the one Socket.IO server on the same port as Express; each user joins the room `user:<id>`; `emitToUsers` does nothing in tests), `authenticateSocket` in `auth.middleware.ts` (the login check when a socket connects), `server.ts` starts and closes it, `message.*` (read a chat, send, the inbox, mark read). `contract.service` exports `contractView`, so the inbox sends the same public contract details as the contract pages.
- Frontend: `lib/socket.ts` (the one connection), the doorbell listener in `AppLayout`, `features/messages/` (`messagesApi`, `ChatPanel` on the contract page, `MessagesPage` at `/messages`), the `'Message'` and `'Conversation'` cache tags, the Messages sidebar link, the `/socket.io` proxy in `vite.config.ts`. New libraries: `socket.io` (backend) and `socket.io-client` (frontend).

**Built in Slice 7 (D-020):**

- Backend: `payout.service` (`approveContract`, `releaseContractPayment`, `runReleaseCheck`, `listMyPayouts`), and in `contract.service` the `ALLOWED_TRANSITIONS` table + `changeContractStatus` (the one way a status changes) and `deliverContract`. New routes `POST /contracts/:id/deliver`, `POST /contracts/:id/approve`, `GET /stripe/payouts`. `server.ts` starts the payout check with `node-cron` and stops it on shutdown. The `account.updated` webhook re-reads the account from Stripe. `config/env.ts` reads `AUTO_RELEASE_MINUTES` (default 10080) and `RELEASE_CHECK_CRON` (default every minute). New library: `node-cron`.
- Frontend: in `ContractDetailPage` the local `DeliverButton` (dialog with an optional message), `ApproveButton` (confirm dialog), `DeliveryNoteCard` and the new `NextStep` states (waiting for approval, payout on hold, paid out); the Active tab of `ContractListPage` also shows DELIVERED; `PayoutList` on `PayoutsPage`; the `'Payout'` cache tag.

**Built in Slice 8 (D-021):**

- Backend: in `payout.service` the claim-first payout paths, `refundContractPayment`, `runRefundCheck` and `cancelContract`; new `dispute.service` (`openDispute`, `listDisputes`, `getDisputeCase`, `decideDispute`) and `admin.service` (`getAdminOverview`, `listUsers`, `setUserSuspended`, `listAdminContracts`); in `contract.service` `markContractCancelled`, `closeContractCheckout` and a conditional save in `startContractCheckout`. New routes `POST /contracts/:id/cancel`, `POST /contracts/:id/dispute` and `routes/admin.routes.ts` (8 admin-only routes). `lib/socket.ts` gets `disconnectUser`. The minute job in `server.ts` now runs the payout check and then the refund check. A suspended user's token gets 401. New migration `cancellations_and_disputes`.
- Frontend: in `ContractDetailPage` the local `CancelButton`, `OpenDisputeButton`, `ContractActions` ("Something wrong?"), `DisputeCard` and `CancelledCard`, plus the disputed and refund states of `NextStep`. `ContractListPage` notes for refunds and disputes (the Active tab also shows DISPUTED). New `features/admin/` (`adminApi`, `AdminOverviewPage` (the admin's dashboard), `AdminDisputesPage`, `AdminDisputePage`, `AdminUsersPage`, `AdminContractsPage`), the `'Admin'` cache tag, and any 401 with a saved token logs the user out with a toast (`app/api.ts`). No new library.

**Deployment (D-024):** the frontend runs on Vercel, the backend (one instance, with the minute check and Socket.IO) on Render, PostgreSQL on Neon. The browser calls the Render API directly (CORS allows only `FRONTEND_URL`) and opens the chat socket there (`VITE_SOCKET_URL`). Stripe sends the checkout events and `account.updated` to two webhook endpoints with their own secrets; the webhook accepts either. The first admin comes from `prisma/create-admin.ts`.

**Planned modules:** none.

## Flow of the main feature(s)

**1. Signup / login (built)**

1. `LoginPage` (react-hook-form) → RTK Query `login` mutation → axios `POST /api/auth/login`.
2. Backend: `validateBody(loginSchema)` → `auth.controller.login` → `auth.service.loginUser`.
3. `loginUser` loads the user _with_ the hash, compares the password with bcrypt (compares against a dummy hash if the email doesn't exist, so the timing doesn't reveal which emails are registered), and returns 401 "Invalid email or password" or 403 if suspended.
4. On success it signs a JWT (`sub` = user id, expires after `JWT_EXPIRES_IN`) and returns `{ accessToken, user }`.
5. Frontend puts `user` into the `getMe` cache, dispatches `loggedIn(token)` → the store listener saves the token to localStorage → `GuestRoute` redirects to `/dashboard`.

Signup is the same through `registerUser`: it hashes the password and creates the user (409 if the email is taken), and the user is logged in straight away.

**2. Every logged-in request (built)**

1. axios adds `Authorization: Bearer <token>`.
2. `requireAuth` verifies the JWT, loads the user from the DB (so a suspended or deleted user is blocked at once) and puts it on `req.user`.
3. `requireRole(...)` checks the role where needed.

**3. Token expiry / logout (built)**

- Expired token → API returns 401 → `axiosBaseQuery` dispatches `loggedOut` → the listener clears localStorage and the cache → `ProtectedRoute` sends the user to `/login`.
- The logout button dispatches the same `loggedOut`. There is no logout API, because a stateless JWT has nothing to revoke on the server (D-003).

**4. Stripe onboarding (built, Slice 4, D-015)**

1. Payouts page → **Connect Stripe** → `POST /api/stripe/onboarding-link` (freelancer only).
2. Backend: no `stripeAccountId` yet → `stripe.accounts.create` (controller properties like Express, US, `transfers`, idempotency key `create-account-<userId>`) → save the `acct_...` id. Then `stripe.accountLinks.create` → a one-time URL → `{ url }`.
3. Browser goes to Stripe's hosted pages; the freelancer enters identity and bank details **at Stripe** (we never see them).
4. Stripe sends the browser back to `/payouts?stripe=return` → the page calls `POST /api/stripe/refresh-status` → backend `stripe.accounts.retrieve` → `payoutsReady = transfers active && payouts_enabled` → returns the user, and the page puts it into the `/auth/me` cache (no extra request). (`?stripe=refresh` = the link expired → "Continue setup" makes a new one.)
5. Later changes arrive as the `account.updated` webhook (see 5).

**5. Stripe webhook (built, Slice 4 base, D-015)**

1. Stripe → `POST /api/stripe/webhook` (no login). `app.ts` gives this one path the **raw body**.
2. `stripe.webhooks.constructEvent(rawBody, Stripe-Signature header, STRIPE_WEBHOOK_SECRET)` → 400 if the signature is wrong.
3. Event types we don't use → 200, nothing stored.
4. One DB transaction: insert the event id into `processed_stripe_events` → apply it (`account.updated` → update `payoutsReady` where `stripeAccountId` matches). A duplicate fails on the insert (P2002) → skipped, 200. If applying fails, everything rolls back → 500 → Stripe retries later. One onboarding sends several `account.updated` events (one per change at Stripe, 6 in the test), so it leaves one row per event id: that's expected.
5. Slice 5: `checkout.session.completed` and `checkout.session.async_payment_succeeded` → `fundContractFromSession` inside the same transaction (see 7). A failed bank payment changes nothing in our DB, so `async_payment_failed` isn't handled (there are no notifications, D-018: the employer sees the contract still awaiting funding and pays again).

**6. Bids (built, Slice 4)**

- Freelancer: `POST /api/bids` → 403 unless the profile is complete and payouts are ready → 404 if the job is missing → 409 if it isn't OPEN or they already bid → create (the unique index on job + freelancer catches the race).
- `GET /api/bids/mine?status=` (freelancer, own bids) · `GET /api/bids?jobId=` (employer, own job only, withdrawn hidden) · `GET /api/bids/bidders/:freelancerId` (employer, 404 unless that freelancer has a not-withdrawn bid on one of their jobs) · `PATCH /api/bids/:id/withdraw` (own PENDING bid on an OPEN job).
- Job page for a freelancer (`BidCard`): loads all their bids (`/bids/mine`) and looks for this job. Found → "Your bid" + status (+ Withdraw while PENDING). Not found and the profile is incomplete or payouts aren't ready → a checklist with links. Otherwise → the form (price starts at the budget, live "You'll receive" = price − 10%, preview only). The API checks every rule again.
- Employer: My jobs cards and the job page show the bid count → `/jobs/:id/bids` (cards with price, days, cover message) → "View profile" → `/freelancers/:id`. "Hire" → see 7.

**7. Hire → contract → fund escrow (built, Slice 5, D-016)**

1. `/jobs/:id/bids` → **Hire** (only on a PENDING bid of an OPEN job) → a confirm dialog with the deal (you pay the price, the freelancer's 10% fee, what they receive, delivery days) → `POST /api/contracts { bidId }` (employer).
2. Backend `hireFreelancer`: the bid must be on your job (404) and PENDING (409). Then **one transaction with conditional updates**: job `OPEN → IN_PROGRESS` (0 rows → 409; this also locks the job row, so a second hire waits and then finds 0 rows), bid `PENDING → ACCEPTED` (0 rows → 409, e.g. just withdrawn), the other pending bids → `REJECTED`, then the contract (`AWAITING_FUNDING`, a copy of price and days, fee = `Math.round(price × 10 / 100)`). The unique `job_id` / `bid_id` on contracts is the last guard (P2002 → 409). The browser goes to `/contracts/:id`.
3. Employer on the contract page → **Fund escrow** → `POST /api/contracts/:id/checkout` → backend reuses the saved Checkout Session while it's open, or creates one (`ui_mode: 'elements'`, price from our DB, `customer_email`, `client_reference_id` + `transfer_group` = contract id, idempotency key `checkout-<id>-<previous session or "first">`) → `{ clientSecret }`.
4. Browser: `CheckoutElementsProvider` + `PaymentElement` (Stripe's form in an iframe: card details go only to Stripe) → **Pay $X** → `checkout.confirm({ redirect: 'if_required' })`. A declined card → error toast, the same session stays open for another try.
5. Paid → the page calls `POST /api/contracts/:id/refresh-payment` → backend retrieves the saved session from Stripe → `fundContractFromSession`. At the same time Stripe sends `checkout.session.completed` → the webhook runs the same function. Only one wins: it updates the contract only `where status = AWAITING_FUNDING` (→ `ACTIVE`, `fundedAt`, `dueAt` = funded + delivery days) and writes one `CHARGE` payment row (`stripe_id` = the `pi_…`, unique). The other sees 0 rows and does nothing.
6. Payment methods that need another page come back to `/contracts/:id?payment=return` → the page runs the same re-check.
7. `GET /api/contracts?status=`, `GET /api/contracts/dashboard` (the dashboard's counts) and `GET /api/contracts/:id` show only your own contracts (employer or freelancer; anyone else → 404). No emails, Stripe ids or session ids in the API.

**8. Escrow lifecycle (Slices 5, 7 and 8 built)**

1. The employer posts a job. Freelancers with a complete profile and a Stripe account bid.
2. The employer accepts a bid → a contract is created (`AWAITING_FUNDING`, job `IN_PROGRESS`) → the employer pays the **price** (a Stripe charge to the platform account = the money is held) → the webhook sets `ACTIVE`.
3. The freelancer clicks "Mark as delivered" → `POST /api/contracts/:id/deliver { message? }` → `ACTIVE → DELIVERED` (conditional update), `delivered_at`, `auto_release_at` = + 7 days.
4. The employer clicks "Approve and release" → `POST /api/contracts/:id/approve` → `approved_at` is saved (only `where status = DELIVERED and approved_at is null`) → `releaseContractPayment`:
   - Stripe first: `transfers.create` (price − fee, USD, to the freelancer's account, `transfer_group` = contract id) with the idempotency key `transfer-<contractId>-<number of FAILED transfer rows>`.
   - Then one transaction: `DELIVERED → COMPLETED` (conditional), the `TRANSFER` payment row (`SUCCEEDED`, `tr_…`), the job `COMPLETED`.
   - Stripe says no (e.g. too little available balance): a `FAILED` row with no Stripe id, the contract stays `DELIVERED` ("Payout on hold"). A lost connection, 409, 429 or 5xx saves nothing, so the next try reuses the same key.
5. Every minute `runReleaseCheck` (node-cron) first **claims** every `DELIVERED` contract whose `auto_release_at` has passed (one update sets `approved_at`), then pays every claimed contract: approved and not paid yet (= retry), or `DISPUTED` and decided RELEASE. An open dispute is never picked. An approval and the check at the same moment update the same row, so only one claim wins (D-021).
6. Payouts page → `GET /api/stripe/payouts` → one row per contract with a payout try: Paid or On hold.
7. Things go wrong: the freelancer cancels (full refund), or either side opens a dispute and the admin decides. See 10.

Spec v2 (D-012) has no "request changes", no split payouts and no cancellation requests.

**10. Cancel, refund, dispute, admin (built, Slice 8, D-021)**

Claim first, then pay: every path that moves money out first wins **one** conditional update in the database, and only the winner calls Stripe (with an idempotency key). Money goes out once: a payout or a refund, never both.

1. **Cancel before funding** (either side) → `POST /api/contracts/:id/cancel` → if a Stripe payment form (Checkout Session) exists, `closeContractCheckout` reads it: open → expired at Stripe; already paid → the contract is funded instead and the cancel gets 409 "This contract was just paid, so it is funded now"; still processing → 409. Then `AWAITING_FUNDING → CANCELLED` (`cancelled_at`, `cancelled_by_id`) only if no new form was opened meanwhile, and the job → `CANCELLED`. A payment form made at the same moment is saved only while the contract still awaits funding, so its client secret is never sent after a cancel.
2. **Cancel after funding** (freelancer only; the employer gets 403 "Open a dispute instead") → `ACTIVE` or `DELIVERED`, not approved → the claim: → `CANCELLED` only `where approved_at is null` → `refundContractPayment`: `refunds.create` (the full price, on the charge's `pi_…`) with the key `refund-<contractId>-<number of FAILED refund rows>` → a `REFUND` row with Stripe's status: succeeded → `SUCCEEDED` ("Refunded"), pending → `PENDING` ("Refund on its way"), a 4xx refusal → `FAILED` with no Stripe id ("Refund on hold"). Approved or completed → 409.
3. **Every minute, after the payout check**, `runRefundCheck`: re-reads each `PENDING` refund at Stripe and saves how it ended; then refunds every `CANCELLED` contract with a charge and no succeeded or pending refund (never tried, or refused before) with the next key.
4. **Open a dispute** (either side) → `POST /api/contracts/:id/dispute { reason }` (20–1000 characters, trimmed) → only `ACTIVE` or `DELIVERED`, not approved → `→ DISPUTED where approved_at is null` + a `disputes` row (`OPEN`), in one transaction. One dispute per contract. Auto-release, approve, deliver and cancel all stop. Both sides keep chatting.
5. **Admin** → Disputes queue (`GET /api/admin/disputes?status=OPEN`, the oldest first) → a case (`GET /api/admin/disputes/:id`: the reason, the delivery, both emails, the Stripe account, every payment with its Stripe id) + the chat, read-only (`GET /api/messages?contractId=`, allowed for an admin only while the contract is `DISPUTED`).
6. **Decide** → `POST /api/admin/disputes/:id/decide { outcome: RELEASE | REFUND, note? }` → the claim is the dispute's `OPEN → RESOLVED` (a second decision gets 409) → RELEASE: `releaseContractPayment` (`DISPUTED → COMPLETED` once paid); REFUND: in the same transaction `DISPUTED → CANCELLED` (cancelled by the admin), then `refundContractPayment`. A refused payout or refund is retried by the minute checks.
7. **Suspend** (`POST /api/admin/users/:id/suspend`, not admins) → the user's open sockets are closed, their token gets 401 "This account is suspended" (the open tab logs out with a toast), login gets 403. `unsuspend` undoes it.
8. **Overview** (`GET /api/admin/overview`): users by role, suspended, contracts by status, open disputes, and money: held in escrow = all charges − payouts − refunds − our fees (a pending refund is still held).

**9. Chat (built, Slice 6, D-019)**

1. Logging in mounts `AppLayout`, which connects the socket (`socket.connect()`). The token goes in the handshake; `authenticateSocket` checks it (valid, user exists, not suspended) and the socket joins `user:<id>`. A refused socket never connects. Logging out disconnects it.
2. Contract page → `ChatPanel` → `GET /api/messages?contractId=` (only that contract's employer and freelancer; anyone else 404; an admin may read, never write, while the contract is `DISPUTED`, Slice 8) → every message, oldest first. Sending, the inbox and "mark read" stay employer and freelancer only (admins 403).
3. Send (Enter) → `POST /api/messages { contractId, text }` → zod trims and checks 1–2000 → 409 if the contract is COMPLETED or CANCELLED → saved → `emitToUsers([employer, freelancer], 'message:new', { contractId })`. The ring holds no text.
4. Every open tab of both people hears the ring → `AppLayout` invalidates that chat's `'Message'` tag and `'Conversation'` → `getMessages` and `getConversations` fetch again (with the normal access check).
5. The receiver's chat now shows an unread message from the other person → `POST /api/messages/read { contractId }` → their messages get `read_at` (no ring: there are no "Seen" ticks).
6. Messages page → `GET /api/messages/conversations` → every contract you're on with the last message and the unread count (the other person's messages without `read_at`), the most recent first (no messages = the hire time). A row opens `/contracts/:id#chat`, and `ChatPanel` scrolls itself into view.
7. Catching up: rings sent while offline are lost, so after every (re)connect and when the browser is back online, `AppLayout` invalidates every chat and the inbox.

## Data model (tables and key fields)

**Built:**

- `users`: `id` (uuid), `email` (unique), `password_hash`, `full_name`, `avatar_url`, `role` (`FREELANCER` | `EMPLOYER` | `ADMIN`, one role per account), `status` (`ACTIVE` | `SUSPENDED`), `created_at`, `updated_at`.
- `freelancer_profiles`: `user_id` (unique), `bio`, `skills` (text[], lowercase), `portfolio_links` (text[]), `location`. Created empty at signup.
- `employer_profiles`: `user_id` (unique), `company_name` (nullable), `bio`, `location`.
- `jobs`: `employer_id`, `title`, `description`, `category` (enum of 7), `skills` (text[]), `budget_cents` (int), `image_url` (nullable), `status` (`OPEN` | `IN_PROGRESS` | `COMPLETED` | `CANCELLED`), indexes on (`status`, `created_at`) and `employer_id`.
- Slice 4: `freelancer_profiles.stripe_account_id` (unique, nullable) + `payouts_ready` (set only from Stripe). `processed_stripe_events`: `id` (= Stripe event id, primary key), `type`, `processed_at`.
- Slice 4: `bids`: `job_id` (→ cascade delete), `freelancer_id`, `price_cents`, `delivery_days`, `cover_message`, `status` (`PENDING` | `ACCEPTED` | `REJECTED` | `WITHDRAWN`), `created_at`, `updated_at`. Unique (`job_id`, `freelancer_id`), index on `freelancer_id`.
- Slice 5: `contracts`: `job_id` (unique), `bid_id` (unique), `employer_id`, `freelancer_id`, `price_cents`, `freelancer_fee_cents`, `delivery_days`, `status` (`AWAITING_FUNDING` | `ACTIVE` | `DELIVERED` | `COMPLETED` | `CANCELLED` | `DISPUTED`), `checkout_session_id` (backend only), `funded_at`, `due_at`, `created_at`, `updated_at`. Indexes on `employer_id` and `freelancer_id`.
- Slice 5: `payments`: `contract_id`, `type` (`CHARGE` | `TRANSFER` | `REFUND`), `status` (`PENDING` | `SUCCEEDED` | `FAILED`), `amount_cents`, `stripe_id` (unique), `created_at`. A row only when Stripe confirms money moved (Slice 5 writes the `CHARGE`). Foreign keys to contracts are `RESTRICT`: a job, bid or user with a contract can't be deleted.
- Slice 7: `contracts` + `delivery_message`, `delivered_at`, `auto_release_at`, `approved_at`, `completed_at`. `payments.stripe_id` is nullable now (a `FAILED` transfer has none) and a `FAILED` transfer also gets a row (D-020).
- Slice 6: `messages`: `contract_id`, `sender_id`, `text` (1–2000, saved trimmed), `read_at` (empty = the other person hasn't opened it), `created_at`. Index on (`contract_id`, `created_at`). No receiver column: it's the other person on the contract. Foreign keys are `RESTRICT`.

- Slice 8: `contracts` + `cancelled_at`, `cancelled_by_id` (the employer, the freelancer or the admin who decided REFUND). `disputes`: `contract_id` (unique: one per contract), `opened_by_id`, `reason`, `status` (`OPEN` | `RESOLVED`), `outcome` (`RELEASE` | `REFUND`, empty while open), `admin_note`, `resolved_by_id`, `resolved_at`, `created_at`, `updated_at`; index on (`status`, `created_at`). `payments` now also gets `REFUND` rows (`PENDING`, `SUCCEEDED`, or `FAILED` with no Stripe id) (D-021).

Naming: camelCase in code, snake_case in the database (`@map`). Migrations are in `backend/prisma/migrations/`. Test users come from `npm run db:seed`.

**Not planned:** no notifications table (D-018) and no attachments table in the MVP.

## External services and how we talk to them

- **PostgreSQL 18** (local, DB `freelancehub`): through Prisma Client only. `DATABASE_URL` is in `backend/.env`.
- **Stripe Connect** (onboarding + webhook built in Slice 4; escrow charges built in Slice 5; transfers built in Slice 7 (from the platform's **available** balance, D-020: test charges made with card `4000 0000 0000 0077` go straight to it); refunds built in Slice 8 (also from the available balance; when it's too low, Stripe keeps a card refund `pending` and finishes it by itself, D-021); US test mode, D-004): the backend uses the Stripe Node SDK with the secret key. Freelancers onboard through Stripe-hosted Express onboarding. Employers pay through Checkout Sessions with the Payment Element on our contract page (D-016): the browser loads Stripe.js with the **publishable** key (`pk_test_…`), and importing `@stripe/stripe-js` loads Stripe's script on every page (Stripe uses it to spot fraud). Payments use separate charges and transfers (`transfer_group` = contract id). Stripe tells us about events through a webhook at `POST /api/stripe/webhook` (signature checked, each event processed once, D-015). Locally the Stripe CLI forwards events: `stripe listen --events "account.updated,checkout.session.completed,checkout.session.async_payment_succeeded" --forward-to localhost:4000/api/stripe/webhook` (with the sandbox's test key if the CLI is logged in to another account; `STRIPE_WEBHOOK_SECRET` = the secret this window prints).
- **Socket.IO** (built, Slice 6, D-019): runs inside our own server on port 4000 at `/socket.io`, for chat only (no notifications, D-018). It's a doorbell: the server sends `message:new { contractId }`, and the browser fetches the messages over REST. In dev the browser reaches it through the Vite proxy (`ws: true`), so there's no CORS setup.
- **No email service**: no emails at all, and no forgot-password (D-009).

Last checked against code: 2026-12-12 (Slice 6 built, not committed yet; no notifications, D-018)
