## Big picture (3-5 lines)

FreelanceHub is an escrow freelancing platform. Employers post jobs and freelancers bid on them. The employer accepts one bid and pays the full amount up front into escrow (held by Stripe). The freelancer is paid only when the employer approves the work, or 7 days after delivery if the employer doesn't respond.

It is a React single-page app (`frontend/`, port 5173) talking to an Express JSON API (`backend/`, port 4000, under `/api`) backed by PostgreSQL through Prisma. **Built so far:** Slice 1 (setup), Slice 2 (auth + design), Slice 3 (profiles + jobs + Cloudinary images) and Slice 4 (Stripe Connect onboarding + webhook base + bids, not committed yet). Everything else below is marked _planned_.

## Main modules (name, what it does, depends on)

**Backend (`backend/src`)**

| Module                                                                              | What it does                                                                                                                                                         | Depends on                          |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `server.ts` / `app.ts`                                                              | Starts the server / builds the Express app (JSON body, `/api` router, error handlers; no CORS needed because the Vite proxy forwards `/api`). Tests import `app.ts`. | routes, middlewares                 |
| `config/env.ts`                                                                     | Reads and checks `.env` (`DATABASE_URL`, `JWT_SECRET` ≥ 32 chars, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`). Crashes early if something is missing.                    | dotenv                              |
| `lib/prisma.ts`                                                                     | The one Prisma client. Hides `passwordHash` from every query by default (`omit`, D-011).                                                                             | config                              |
| `routes/index.ts`                                                                   | Mounts all feature routers + `GET /api/health` (checks the DB with `SELECT 1`).                                                                                      | feature routes                      |
| Auth feature: `auth.routes` → `auth.controller` → `auth.service` + `auth.validator` | Signup, login, "who am I". Routes pick middleware, controllers handle `req`/`res` only, services hold the logic, validators are zod schemas.                         | Prisma, bcryptjs, jsonwebtoken, zod |
| `middlewares/auth.middleware.ts`                                                    | `requireAuth` (checks the JWT, loads the user from the DB, blocks suspended users) and `requireRole('EMPLOYER')`.                                                    | auth.service                        |
| `middlewares/validate.middleware.ts`                                                | `validateBody(schema)`: runs zod, returns 400 with field errors.                                                                                                     | zod                                 |
| `middlewares/error.middleware.ts`                                                   | 404 for unknown routes. Turns any thrown error into JSON (`ApiError` → its status, anything else → 500).                                                             | `utils/ApiError.ts`                 |

**Frontend (`frontend/src`)**

| Module                                     | What it does                                                                                                                    | Depends on                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `main.tsx`                                 | Wraps the app in Redux Provider, ThemeProvider (light/dark), Router and Toaster.                                                | everything below             |
| `lib/axios.ts`                             | The one axios instance (`baseURL: /api`, adds `Authorization: Bearer <token>`), token helpers for localStorage, `toApiError`.   | axios                        |
| `app/api.ts`                               | RTK Query base API using `axiosBaseQuery`. A 401 while logged in dispatches `loggedOut`.                                        | lib/axios, authSlice         |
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

**Planned modules:** contracts + escrow funding (5), chat + notifications with Socket.IO (6), delivery + payout + auto-release (7), cancel + disputes (8), admin panel (9), Playwright + books check (10).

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
4. One DB transaction: insert the event id into `processed_stripe_events` → apply it (`account.updated` → update `payoutsReady` where `stripeAccountId` matches). A duplicate fails on the insert (P2002) → skipped, 200. If applying fails, everything rolls back → 500 → Stripe retries later.
5. Slice 5 adds `payment_intent.succeeded` / `payment_failed` to the same handler.

**6. Bids (built, Slice 4)**

- Freelancer: `POST /api/bids` → 403 unless the profile is complete and payouts are ready → 404 if the job is missing → 409 if it isn't OPEN or they already bid → create (the unique index on job + freelancer catches the race).
- `GET /api/bids/mine?status=` (freelancer, own bids) · `GET /api/bids?jobId=` (employer, own job only, withdrawn hidden) · `GET /api/bids/bidders/:freelancerId` (employer, 404 unless that freelancer has a not-withdrawn bid on one of their jobs) · `PATCH /api/bids/:id/withdraw` (own PENDING bid on an OPEN job).
- Job page for a freelancer (`BidCard`): loads all their bids (`/bids/mine`) and looks for this job. Found → "Your bid" + status (+ Withdraw while PENDING). Not found and the profile is incomplete or payouts aren't ready → a checklist with links. Otherwise → the form (price starts at the budget, live "You'll receive" = price − 10%, preview only). The API checks every rule again.
- Employer: My jobs cards and the job page show the bid count → `/jobs/:id/bids` (cards with price, days, cover message) → "View profile" → `/freelancers/:id`. "Hire" is disabled until Slice 5.

**7. Escrow lifecycle (planned, Slices 5-8)**

1. The employer posts a job. Freelancers with a complete profile and a Stripe account bid.
2. The employer accepts a bid → a contract is created (`AWAITING_FUNDING`, job `IN_PROGRESS`) → the employer pays the **price** (a Stripe charge to the platform account = the money is held) → the webhook sets `ACTIVE`.
3. The freelancer delivers (`DELIVERED`) → the employer approves → the platform transfers **price − 10%** to the freelancer's Stripe account → `COMPLETED`.
4. If the employer does nothing for 7 days after delivery, a scheduled check releases the payment (D-005). The same check retries failed payouts.
5. Things go wrong:
   - The freelancer cancels → full refund → `CANCELLED`.
   - Either side opens a dispute (`DISPUTED`, auto-release stops) → the admin chooses release or refund (Slice 8).

Spec v2 (D-012) has no "request changes", no split payouts and no cancellation requests.

## Data model (tables and key fields)

**Built:**

- `users`: `id` (uuid), `email` (unique), `password_hash`, `full_name`, `avatar_url`, `role` (`FREELANCER` | `EMPLOYER` | `ADMIN`, one role per account), `status` (`ACTIVE` | `SUSPENDED`), `created_at`, `updated_at`.
- `freelancer_profiles`: `user_id` (unique), `bio`, `skills` (text[], lowercase), `portfolio_links` (text[]), `location`. Created empty at signup.
- `employer_profiles`: `user_id` (unique), `company_name` (nullable), `bio`, `location`.
- `jobs`: `employer_id`, `title`, `description`, `category` (enum of 7), `skills` (text[]), `budget_cents` (int), `image_url` (nullable), `status` (`OPEN` | `IN_PROGRESS` | `COMPLETED` | `CANCELLED`), indexes on (`status`, `created_at`) and `employer_id`.
- Slice 4: `freelancer_profiles.stripe_account_id` (unique, nullable) + `payouts_ready` (set only from Stripe). `processed_stripe_events`: `id` (= Stripe event id, primary key), `type`, `processed_at`.
- Slice 4: `bids`: `job_id` (→ cascade delete), `freelancer_id`, `price_cents`, `delivery_days`, `cover_message`, `status` (`PENDING` | `ACCEPTED` | `REJECTED` | `WITHDRAWN`), `created_at`, `updated_at`. Unique (`job_id`, `freelancer_id`), index on `freelancer_id`.

Naming: camelCase in code, snake_case in the database (`@map`). Migrations are in `backend/prisma/migrations/`. Test users come from `npm run db:seed`.

**Planned** (key fields are in spec §5; exact columns are fixed in each slice): `contracts` + `payments` (5), `messages` + `notifications` (6), delivery fields on `contracts` (7), `disputes` (8). No attachments table in the MVP.

## External services and how we talk to them

- **PostgreSQL 18** (local, DB `freelancehub`): through Prisma Client only. `DATABASE_URL` is in `backend/.env`.
- **Stripe Connect** (onboarding + webhook built in Slice 4; payments planned from Slice 5; US test mode, D-004): the backend uses the Stripe Node SDK with the secret key. Freelancers onboard through Stripe-hosted Express onboarding. Payments use separate charges and transfers. Stripe tells us about events through a webhook at `POST /api/stripe/webhook` (signature checked, each event processed once, D-015). Locally the Stripe CLI forwards events: `stripe listen --events account.updated --forward-to localhost:4000/api/stripe/webhook`.
- **Socket.IO** (planned, Slice 6): runs inside our own server, for chat and live notifications.
- **No email service**: no emails at all, and no forgot-password (D-009).

Last checked against code: 2026-12-11 (Slice 4 built, not committed; last commit `775be9e`)
