# Decisions

## D-001: App stack — React + Node/Express (TypeScript) + Prisma 6 (2026-12-09)

- Problem: Pick a stack that handles money safely, supports real-time chat, and shows real backend skills in interviews.
- Options: A) MERN (Mongo) / B) React + Express (TypeScript) + PostgreSQL + Socket.IO / C) Next.js + Supabase
- Chosen: **B**. React + Tailwind frontend, Node + Express backend in TypeScript, an ORM, and Socket.IO for chat. Backend layering is controller → service, with no repository layer.
- Why: Postgres transactions fit escrow. Building the backend yourself gives real things to talk about in interviews (state machine, webhooks, idempotency).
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

## D-003: Auth — JWT access token + refresh token (2026-12-09)

- Problem: Sign-up/login with roles and email verification. REST calls and Socket.IO both need to authenticate.
- Options: A) Hand-built auth / B) Auth library (Better Auth / Auth.js) / C) Managed (Clerk, Supabase Auth)
- Chosen: **Hand-built JWT**: a short-lived access token plus a long-lived refresh token. Passwords are hashed.
- Why: You understand every part, and it makes good interview material.
- Tradeoff I accept: You own the security details (expiry, rotation, logout, password hashing). Follow the OWASP cheat sheets.
- Revisit if: Security bugs keep appearing. Then switch to a library.
- Details to confirm in slice S1: access token in memory and refresh token in an httpOnly cookie; refresh tokens stored hashed in the DB and rotated on every use.

## D-004: Payments — Stripe Connect, Express accounts, separate charges and transfers, US test mode (2026-12-09)

- Problem: Hold the employer's money and decide later to release, refund or split it.
- Options: A) Separate charges and transfers / B) Destination charges / C) Authorise now, capture later
- Chosen: **A**, with the platform's Stripe account set to **US, test mode only**, and USD currency.
- Why: The only option that holds funds and allows a later release, refund or split. Choosing a US test account avoids India's Connect restrictions.
- Tradeoff I accept: The app must track who is owed what. Every transfer and refund uses an idempotency key, and webhooks are processed once only.
- Revisit if: The project ever handles real money. That would need a legal and licensing check plus live-mode review.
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
- Why: Fewer, bigger steps that are still each testable end to end. One naming style makes the code easy to read in interviews.
- Tradeoff I accept: Each slice is larger and takes longer to review.
- Revisit if: A slice gets too big to test in one sitting. Then split it.
