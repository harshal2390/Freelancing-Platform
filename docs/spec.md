# FreelanceHub — Product Spec (MVP)

> Status: **v2 · 2026-12-10 · complete**. All product questions are answered (simplified scope D-012, images D-014). Stripe onboarding and bid details added 2026-12-11 (D-015). Hiring and escrow funding details added 2026-12-11 (D-016). Notifications removed on 2026-12-12: Socket.IO is for chat only (D-018). Chat details added 2026-12-12 (D-019).
> Tech stack and decisions: see [decisions.md](decisions.md).
> Purpose: a working, portfolio-grade prototype that shows real-world engineering (escrow payments, real-time chat, roles) for junior software developer interviews.

---

## 1. Problem

Freelancers often finish a project and then get paid **partly or not at all** by the employer. Nothing protects the freelancer once the work is handed over.

**Solution: escrow.** The employer pays the full project amount **up front**. The platform holds it, and releases it to the freelancer only when the work is delivered and approved. If the project fails, the money goes back to the employer.

Not in scope: protecting employers from bad freelancers beyond the dispute and refund rules in §7.

---

## 2. Users & roles

| Role           | Can do                                                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Employer**   | Edit profile, post / edit / delete jobs, browse all jobs, review bids and view bidders' profiles, hire, fund escrow, chat, approve, open a dispute |
| **Freelancer** | Edit profile, connect Stripe, browse all jobs, bid, chat, mark work as delivered, cancel a contract (refunds the employer), open a dispute         |
| **Admin**      | Decide disputes (release or refund), suspend / unsuspend users, view users, jobs and contracts                                                     |

- **Audience:** IT and tech projects (development, design, etc.). Demo / portfolio product.
- **Country and money:** **US only, USD only.** Stripe test mode only.
- **Account checks:** no email verification and no ID/KYC checks. Stripe handles payout identity checks during Stripe Connect onboarding (test mode).
- **Cost to users:** free to sign up. The platform earns only from the freelancer fee (§3.7).

---

## 3. MVP features

### 3.1 Accounts

- Sign up and log in with email and password.
- Each account picks **one** role at signup: Freelancer or Employer. Admins are created only by the seed script.
- Login gives one JWT access token (no refresh token, D-003). When it expires, the user logs in again. Logout happens in the browser.
- A suspended user can't log in, and their token stops working at once.

### 3.2 Profiles

- **Both roles:** an optional **profile photo** (shown on the profile and in the header avatar; initials when there's none).
- **Freelancer profile:** bio, skills (1–15), portfolio links (0–5 URLs), location. No hourly rate.
- **Employer profile:** company name (optional), bio, location.
- **Images:**
  - JPG, PNG or WebP, max 2 MB.
  - Uploaded from the browser straight to **Cloudinary** with a signature from our backend (D-014). We store only the image URL, and the backend accepts only URLs from our own Cloudinary account.
  - Old images aren't deleted from Cloudinary when they are replaced.
- The user's full name comes from signup and isn't edited on the profile page.
- A freelancer profile is **complete** when it has a bio, at least one skill and a location. A freelancer needs a **complete profile and payouts ready** before they can bid.
- **Payouts (Stripe Connect, D-015):**
  - On the Payouts page the freelancer clicks **Connect Stripe**. The first click creates their Stripe connected account (Express-style). Every click makes a new one-time onboarding link (it expires within minutes).
  - The freelancer fills in Stripe's own pages (identity, bank). We never see those details; we store only the Stripe account id.
  - **Payouts ready** = Stripe says the account's `transfers` capability is `active` **and** payouts are enabled. Coming back from Stripe is not proof: we ask Stripe when the freelancer returns, and the `account.updated` webhook keeps it up to date later.
  - The page shows one of: **Not connected**, **Setup not finished** (Continue setup), **Payouts ready** (green). The list of payouts comes in Slice 7.
  - Employers and admins have no Stripe account.
- **Who sees what:**
  - An employer can view a freelancer's profile **only if that freelancer has a (not withdrawn) bid on one of the employer's jobs**. The profile opens on its own page from the bid card. Anyone else gets "not found".
  - A bidder's profile shows name, photo, location, bio, skills and links. **Never** the email or anything about Stripe.
  - A job page shows the employer's name, company and location to everyone.

### 3.3 Jobs

- An employer creates a job with a title, description, category, required skills (1–10) and a **fixed budget**, plus an optional **cover image** (same image rules as §3.2). Jobs have **no deadline** (the deadline lives on the contract, §3.5) and **no file attachments** (links can go in the description).
- Jobs are shown as a **grid of cards**: cover image (or a category placeholder), title, budget, category, up to 3 skills, employer and posted time.
- **Categories (fixed list):** Web development, Mobile development, Design, Writing, Data & AI, DevOps, Other.
- **Everyone logged in browses all OPEN jobs** (employers too). Only freelancers can bid.
- **Search:**
  - The keyword matches the title (partial, any case) **or** one skill exactly (skills are saved in lowercase).
  - Optional category filter. Newest first, 12 per page.
- **Job states:**

  ```
  OPEN ──hire──▶ IN_PROGRESS ──▶ COMPLETED
    │                  └──────────▶ CANCELLED
    └─ edit / delete (only while OPEN)
  ```

  - The job status follows its contract and changes in the same DB transaction: contract created → `IN_PROGRESS`, completed → `COMPLETED`, cancelled → `CANCELLED`.
  - An employer who doesn't want to hire **deletes** the job (there is no "closed" state). Deleting a job also deletes its bids.

### 3.4 Bids

- A freelancer submits a bid on an OPEN job with a **price** ($5–$100,000, like the job budget), a **delivery time** (1–90 days) and a **cover message** (20–2000 characters).
- The bid price can differ from the job's budget.
- While typing, the bid form shows a live preview: price, platform fee (10%) and **"You'll receive"**. The real fee is calculated and saved by the backend when the contract is created (§3.7).
- If the freelancer isn't allowed to bid yet, the job page shows a short checklist instead of the form: "Complete your profile" and/or "Connect Stripe", each with a link.
- **One bid per freelancer per job** (a database rule). A bid **can't be edited**. The freelancer can only **withdraw** a pending bid while the job is OPEN, and can't bid again on that job afterwards.
- Bid states: `PENDING → ACCEPTED / REJECTED / WITHDRAWN`. "My bids" has tabs: Pending · Accepted · Not selected · Withdrawn.
- The employer sees all bids on their job **except withdrawn ones**, and accepts **one** (Slice 5). All other pending bids become `REJECTED` ("not selected"). One hire per job.
- The employer's "My jobs" cards and job page show the **bid count** (withdrawn bids don't count).
- A freelancer never sees other freelancers' bids.

### 3.5 Contracts & escrow

- Accepting a bid creates a **contract** for the bid price: a **single full payment**, no milestones.
- **Hiring** happens in one step after a confirm dialog with the amount breakdown: the contract is created, the other pending bids become "not selected", and the job becomes `IN_PROGRESS`. If someone else was hired first, or the bid was just withdrawn, the hire is refused (409) and nothing changes (D-016).
- The employer must **fund the full price** through Stripe before work starts. Until then, the contract is `AWAITING_FUNDING`.
- **Paying:** on the contract page the employer sees the breakdown, then pays in Stripe's card form (the Payment Element) without leaving the page. Card details go only to Stripe. The contract becomes `ACTIVE` when Stripe confirms the payment (the webhook, or a re-check right after paying). A declined or failed payment leaves it `AWAITING_FUNDING`, and the employer can try again (E6).
- Funds are held in the platform's Stripe balance. The freelancer has **no wallet**: money goes from escrow straight to their Stripe connected account.
- **Due date** = funded date + the bid's delivery days. It is **only shown** (with an "Overdue" badge). Nothing happens automatically when it passes.
- **Contract states:**

  ```
  AWAITING_FUNDING ──pay──▶ ACTIVE ──deliver──▶ DELIVERED ──approve / 7 days──▶ COMPLETED
         │                    │                     │
         │ cancel             │ freelancer cancels  │ freelancer cancels
         ▼ (no money)         ▼ (full refund)       ▼ (full refund)
     CANCELLED            CANCELLED             CANCELLED
                              │                     │
                              └──── dispute ────────┴──▶ DISPUTED ──admin──▶ COMPLETED or CANCELLED
  ```

- Every status change goes through **one table of allowed transitions** in the code. Anything else is rejected (409).

### 3.6 Delivery, approval & payout

- The freelancer clicks **"Mark as delivered"**, with an optional message (up to 2000 characters, saved trimmed). Only while the contract is `ACTIVE`. The contract becomes `DELIVERED`, with `delivered_at` and `auto_release_at` (= delivered_at + 7 days).
- The employer either **approves** (money is released) or **opens a dispute** (Slice 8). There is **no "request changes" loop**. The two sides talk in chat before delivery.
- **Auto-release:** if the employer does nothing for **7 days** after delivery, the money is released automatically. A scheduled check runs every minute (`node-cron`, D-005, D-020). A dispute stops the auto-release: the check only picks `DELIVERED` contracts.
- **Payout:** the platform transfers `price − freelancer fee` (USD) from its Stripe balance to the freelancer's Stripe connected account. Then the contract and the job become `COMPLETED`, and a `TRANSFER` payment is saved (`SUCCEEDED`, the Stripe transfer id `tr_…`).
- **If the transfer fails** (the freelancer's Stripe account is restricted, or the platform's available balance is too low): a `TRANSFER` payment is saved as `FAILED`, the contract stays `DELIVERED`, both sides see "Payout on hold", and the scheduled check tries again every minute. An approval is kept, so the retry doesn't wait for the 7 days.
- **Payouts page:** the freelancer sees a list of their payouts (job, amount, date, Paid / On hold).

### 3.7 Commission

- **Only the freelancer pays a fee: 10% of the price** (a config value, `PLATFORM_FEE_PERCENT`).
- The employer pays exactly the price. The freelancer receives `price − 10%`.
- The fee is calculated in cents and rounded to the nearest cent. It is saved on the contract when the contract is created.
- **Stripe's own processing fee is paid by the platform** (it comes out of the platform's commission). It isn't added to either user's amount.
- A refund always returns the **full price** to the employer. The platform earns nothing on a refunded contract.
- The amount breakdown is shown before the employer hires and before they pay.

### 3.8 Cancellation

- **Before funding** (`AWAITING_FUNDING`): either side can cancel. No money moves.
- **After funding** (`ACTIVE` or `DELIVERED`): **only the freelancer** can cancel, and the employer gets a **full refund**. The freelancer is giving up their own money, so this is safe.
- An employer who wants out after funding **opens a dispute** (§3.9). This keeps the freelancer protected.

### 3.9 Disputes (simple: admin decides)

- Either side can open a dispute on an `ACTIVE` or `DELIVERED` contract, with a reason (20–1000 characters). The contract becomes `DISPUTED`, and auto-release stops.
- One open dispute per contract. Chat stays open during the dispute.
- The admin reads the reason, the delivery message and the chat. Then the admin picks one:
  - **Release to the freelancer:** transfer `price − fee` → contract `COMPLETED`.
  - **Refund the employer:** full refund → contract `CANCELLED`.
- **No split** and no time window for the two sides to agree first. The admin can add a short note explaining the decision.

### 3.10 Real-time chat

- Chat exists **only inside a contract**, between its employer and freelancer, from the moment the contract is created. There is no chat before hiring.
- **Text only** (1–2000 characters). No files in chat.
- Messages are real-time and kept **forever**. After the contract is `COMPLETED` or `CANCELLED`, the chat is read-only.
- The chat sits on the contract page. The **Messages** page lists your conversations (every contract you are part of), newest message first (a chat with no messages yet counts from the hire), with the last message and an **unread count**; a row opens the chat on the contract page. Opening a chat marks the other person's messages as read. These counts are not notifications (there are none, §3.11).
- No typing indicator, online status or "Seen" ticks.
- An admin can read the chat of a **disputed** contract (Slice 8).
- How it works (D-019): reading and sending are normal API calls. A socket only tells both browsers "this chat has a new message", and they reload it.

### 3.11 Notifications: none (D-018)

- Removed on 2026-12-12. There are **no notifications**: no bell, no email, no SMS.
- People see what changed (a new bid, a hire, funding, delivery, a payout) when they open or refresh the page.
- Socket.IO is used **only for chat** (§3.10).

### 3.12 Admin panel

- Admins are created by the seed script.
- They see lists of users, jobs and contracts (each contract shows its payments).
- **Dispute queue:** release or refund. These are the **only** money actions an admin can take, and only on disputed contracts.
- Suspend or unsuspend a user. Admins can't be suspended.

---

## 4. Out of scope (MVP)

- Ratings and reviews
- A "request changes" loop after delivery
- Split payouts in disputes, and a self-agreement window before the admin decides
- Cancellation requests that the other side must accept (only the rules in §3.8)
- Automatic refunds for missed deadlines, and expiry timers for unfunded contracts
- Job deadlines (only the contract due date)
- An hourly rate on profiles, hourly contracts, milestones, partial payments
- A wallet or stored balance for freelancers, and a wallet history screen for employers
- File uploads other than the profile photo and the job cover image (no PDFs, no chat files, no portfolio files: portfolio uses links)
- Any email or SMS (verification, notifications), "forgot password"
- In-app notifications (a bell or alerts): removed on 2026-12-12 (D-018)
- Refresh tokens and "log out of all devices"
- Employers searching for and inviting freelancers directly
- Blocking contact details in chat
- Mobile app, video calls, multiple currencies, teams/agencies, subscriptions, AI matching
- Real money (Stripe test mode only) and chargeback handling

---

## 5. Data (main entities)

Money is always stored as **whole-number cents** (`Int`). All times are stored in **UTC** and shown in the browser's local time. ✅ = the table exists.

| Entity                      | Key fields                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User** ✅                 | email (unique), password hash, full name, avatar url, role (FREELANCER / EMPLOYER / ADMIN), status (ACTIVE / SUSPENDED), created_at                                                                                                                                                                        |
| **FreelancerProfile** ✅    | user (1:1), bio, skills[], portfolio links[], location, Stripe connected account id, payouts-ready flag                                                                                                                                                                                                    |
| **EmployerProfile** ✅      | user (1:1), company name, bio, location                                                                                                                                                                                                                                                                    |
| **Job** ✅                  | employer, title, description, category, skills[], budget (cents), image url (optional), status (OPEN / IN_PROGRESS / COMPLETED / CANCELLED), created_at                                                                                                                                                    |
| **Bid** ✅                  | job, freelancer, price (cents), delivery days, cover message, status (PENDING / ACCEPTED / REJECTED / WITHDRAWN). Unique (job, freelancer)                                                                                                                                                                 |
| **Contract** ✅             | job (unique), bid (unique), employer, freelancer, price, freelancer fee, delivery days (copied from the bid), status, Stripe Checkout Session id (backend only), funded_at, due_at, delivery message, delivered_at, auto_release_at, approved_at, completed_at. Later: cancelled_at                        |
| **Payment** ✅              | contract, type (CHARGE / TRANSFER / REFUND), amount (cents), Stripe reference id (unique, `pi_…` for a charge, `tr_…` for a transfer, empty for a failed transfer), status (PENDING / SUCCEEDED / FAILED), created_at. Written when Stripe confirms money moved (D-016), and for a failed transfer (D-020) |
| **Dispute**                 | contract, opened_by, reason, status (OPEN / RESOLVED), outcome (RELEASE / REFUND), admin note, resolved_by, resolved_at                                                                                                                                                                                    |
| **ProcessedStripeEvent** ✅ | Stripe event id (primary key), type, processed_at: each Stripe event is handled once only                                                                                                                                                                                                                  |
| **Message** ✅              | contract, sender, text (1–2000, saved trimmed), read_at (empty = the other person hasn't opened it), created_at (the send time). No receiver: it's the other person on the contract (D-019)                                                                                                                |

The `CancellationRequest` table from v1 was removed (§3.8 needs no request records). The `Notification` table was removed with notifications (D-018). The platform's commission isn't a Stripe payment: it is the contract's `freelancer fee`.

---

## 6. Main flows

### 6.1 Happy path

1. The employer and the freelancer sign up.
2. The freelancer completes their profile and connects Stripe (test mode).
3. The employer posts a job.
4. The freelancer browses or searches jobs and submits a bid.
5. The employer reviews the bids (and the bidders' profiles) and accepts one. A **contract** is created, the other bids are rejected, and the job becomes IN_PROGRESS.
6. The employer **pays the full price** through Stripe. The money is held in escrow and the contract becomes **ACTIVE** (with a due date).
7. Both sides chat in real time inside the contract.
8. The freelancer **marks the work as delivered**.
9. The employer **approves**, or does nothing for 7 days and the payment auto-releases.
10. The platform transfers **price − 10%** to the freelancer's Stripe account. The contract and the job become **COMPLETED**.

### 6.2 Something goes wrong

- The freelancer can't finish → the freelancer cancels → full refund → CANCELLED.
- The employer is unhappy, or the freelancer disappears → the employer opens a dispute → the admin releases or refunds.
- The employer doesn't approve and doesn't answer → auto-release after 7 days. If the employer opened a dispute, the admin decides instead.

---

## 7. Edge cases & rules

| #   | Situation                                            | Rule                                                                                                                                          |
| --- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Employer doesn't respond after delivery              | Auto-release after **7 days**, unless a dispute is open.                                                                                      |
| E2  | Freelancer disappears or the contract is overdue     | No automatic refund. The employer opens a dispute, and the admin refunds.                                                                     |
| E3  | Employer never funds the contract                    | It stays `AWAITING_FUNDING`. Either side can cancel it at no cost, and the job becomes CANCELLED. No expiry timer.                            |
| E4  | Disagreement over the work                           | Dispute → the admin decides: release or refund (§3.9).                                                                                        |
| E5  | Cancellation                                         | Before funding: either side, free. After funding: the freelancer only, full refund. The employer uses a dispute (§3.8).                       |
| E6  | Card declined or payment fails                       | It stays `AWAITING_FUNDING`, and the employer can retry. No work starts without funding.                                                      |
| E7  | Payout transfer fails                                | The payment is `FAILED`, the contract stays `DELIVERED`, both sides see "Payout on hold", and the scheduled check retries (§3.6).             |
| E8  | Commission on refunds                                | None. The employer gets the full price back. The platform absorbs Stripe's processing fee.                                                    |
| E9  | Duplicate or retried Stripe events                   | Each event is processed **once only** (`ProcessedStripeEvent`). Transfers and refunds use an idempotency key. Money is never moved twice.     |
| E10 | User suspended mid-contract                          | They can't log in. The contract stays as it is. The other side can open a dispute, and the admin resolves it.                                 |
| E11 | Approve and auto-release at the same moment          | Only one wins: the status changes with a conditional update (`where status = DELIVERED`), and only the request that changed the row pays out. |
| E12 | Edit or delete a job that isn't OPEN                 | Rejected (409).                                                                                                                               |
| E13 | Chargebacks / fraud                                  | Stripe's standard protections. Not handled in the MVP (test mode).                                                                            |
| E14 | Freelancer leaves Stripe onboarding half-way         | Not payouts ready. The Payouts page shows "Setup not finished" + Continue setup (a new link to the same Stripe account).                      |
| E15 | Freelancer's Stripe account becomes restricted later | The `account.updated` webhook sets payouts ready to false, so they can't place new bids. Their existing bids stay.                            |
| E16 | Stripe events arrive late or out of order            | Possible (Stripe doesn't promise order). The `account.updated` webhook doesn't trust the event: it re-reads the account from Stripe (D-020).  |

---

## 8. Testing approach

- **Automated tests (Jest + Supertest, Prisma mocked):**
  - Every allowed and every blocked contract transition.
  - Fee maths in cents.
  - Auto-release timing.
  - Dispute outcomes.
  - Role and ownership rules (e.g. a freelancer can't approve, an employer can't edit another employer's job).
- **Stripe test mode, end to end:**
  - Fund with test cards (success, decline, 3-D Secure).
  - Release to a test connected account.
  - Refund.
- **Manual checklist:** happy path (§6.1), auto-release, freelancer cancel, dispute → admin release, dispute → admin refund, declined card.
- **Real-time chat:** two browsers messaging inside the same contract, and an outsider being blocked.
- **Playwright** (Slice 9): the full happy path.

**Critical invariants (confirmed):**

1. Money is **only released** by employer approval, the 7-day auto-release, or an admin dispute decision.
2. Money is **never moved twice**, and a contract is never both refunded and released.
3. **The books balance:** a completed contract has `charge = transfer + freelancer fee`. A cancelled, funded contract has `charge = refund`. Stripe's processing fee is the platform's cost and sits outside this check.
4. Only the two parties on a contract can read its chat, plus an admin when the contract is disputed.
5. Contract status changes only through the allowed-transitions table.

---

## 9. Decisions log

| Date       | Decision                                                                      |
| ---------- | ----------------------------------------------------------------------------- |
| 2026-12-09 | Auto-release after **7 days** of employer silence following delivery          |
| 2026-12-09 | Freelancer must connect Stripe **before bidding**                             |
| 2026-12-09 | Every Stripe event processed once only                                        |
| 2026-12-09 | Ratings & reviews **removed** from the MVP                                    |
| 2026-12-09 | One role per account. No email of any kind, no forgot-password                |
| 2026-12-09 | Auth = single JWT access token in localStorage, no refresh token (for now)    |
| 2026-12-10 | **Simplified scope (D-012):** see the list below                              |
| 2026-12-10 | Profile photo + job cover image through **Cloudinary** signed uploads (D-014) |
| 2026-12-11 | Stripe Connect onboarding, webhook base, bids, bidder profile page (D-015)    |
| 2026-12-11 | Hire → contract → fund escrow with the Payment Element (D-016)                |
| 2026-12-12 | No notifications; Socket.IO for chat only; Slices 8 + 9 merged (D-018)        |
| 2026-12-12 | Chat: REST + a socket "doorbell", inbox with unread counts (D-019)            |
| 2026-12-13 | Delivery, approval, auto-release and payout (D-020)                           |

D-012 in short: US/USD only. No job deadline (contract due date only). Job states OPEN / IN_PROGRESS / COMPLETED / CANCELLED, with edit and delete while OPEN. Everyone browses jobs. Employers see bidders' profiles only. A complete profile is needed to bid. Bids can't be edited, only withdrawn. No hourly rate. No "request changes". A dispute is decided by the admin (release or refund, no split). Only the freelancer can cancel after funding. Freelancer fee 10% only, and the platform pays Stripe's fees. 5 notification triggers (removed later by D-018). Text-only chat. Search by title + skills. (Images were later added by D-014: only a profile photo and a job cover image.)

## 10. Open questions

| #                                                                                                                                    | Question | Status |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------ |
| None. Every question (Q2–Q19) was answered on 2026-12-10 and folded into the sections above (Q19, file storage = Cloudinary, D-014). |
