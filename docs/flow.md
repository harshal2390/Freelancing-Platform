## Big picture (3-5 lines)

FreelanceHub is an escrow freelancing platform. Employers post jobs and freelancers bid on them. The employer accepts one bid and pays the full amount up front into escrow (held by Stripe). The freelancer is paid only when the employer approves the work, or 7 days after delivery if the employer doesn't respond.

It is a React single-page app (`frontend/`, port 5173) talking to an Express JSON API (`backend/`, port 4000, under `/api`) backed by PostgreSQL through Prisma. **Built so far:** Slice 1 (setup) and Slice 2 (auth + design). Everything else below is marked _planned_.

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

**Planned modules:** profiles + jobs (Slice 3), Stripe Connect + bids (4), contracts + escrow funding (5), chat + notifications with Socket.IO (6), delivery + payout + auto-release (7), cancel + disputes (8), admin + attachments (9).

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

**4. Escrow lifecycle (planned, Slices 4-8)**

1. The employer posts a job. Freelancers (with a Stripe Connect account) bid.
2. The employer accepts a bid → a contract is created → the employer pays the full amount (Stripe charge to the platform account = money is held).
3. The freelancer delivers → the employer approves → the platform transfers the money minus the fee to the freelancer's Stripe account.
4. If the employer does nothing for 7 days after delivery, a scheduled check releases the payment (D-005).
5. Cancel or dispute instead → an admin decides refund or release (Slice 8).

## Data model (tables and key fields)

**Built:**

- `users`: `id` (uuid), `email` (unique), `password_hash`, `full_name`, `role` (`FREELANCER` | `EMPLOYER` | `ADMIN`, one role per account), `status` (`ACTIVE` | `SUSPENDED`), `created_at`, `updated_at`.

Naming: camelCase in code, snake_case in the database (`@map`). Migrations are in `backend/prisma/migrations/`. Test users come from `npm run db:seed`.

**Planned** (each one is designed in its own slice, so the fields aren't decided yet): profiles and jobs (3), bids (4), contracts + payments (5), messages + notifications (6), deliveries (7), disputes (8), attachments (9).

## External services and how we talk to them

- **PostgreSQL 18** (local, DB `freelancehub`): through Prisma Client only. `DATABASE_URL` is in `backend/.env`.
- **Stripe Connect** (planned, Slice 4+, US test mode, D-004): the backend uses the Stripe Node SDK with the secret key. Freelancers onboard through Stripe-hosted Express onboarding. Payments use separate charges and transfers. Stripe tells us about events through a webhook (an endpoint whose signature we check; the exact path is decided in Slice 4).
- **Socket.IO** (planned, Slice 6): runs inside our own server, for chat and live notifications.
- **No email service**: no emails at all, and no forgot-password (D-009).

Last checked against code: 2026-12-10 (commit `1b1b250`)
