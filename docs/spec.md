# FreelanceHub — Product Spec (MVP)

> Status: Draft v1 · 2026-12-09
> Tech stack: see [decisions.md](decisions.md) (D-001 to D-005)
> Purpose: a working, portfolio-grade prototype that shows real-world engineering (escrow payments, real-time chat, roles) for junior software developer interviews.

---

## 1. Problem

Freelancers often finish a project and then get paid **partly or not at all** by the employer. Nothing protects the freelancer once the work is handed over.

**Solution: escrow.** The employer pays the full project amount **up front**. The platform holds it, and releases it to the freelancer only when the work is delivered and approved. If the project fails, the money goes back to the employer.

Not in scope: protecting employers from bad freelancers beyond the refund rules in §8. The reverse problem (employer pays, freelancer underdelivers) is not a goal of this product.

---

## 2. Users & roles

| Role           | Can do                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Employer**   | Post jobs, review bids, hire a freelancer, fund escrow, chat, approve delivery, request cancellation, open a dispute                   |
| **Freelancer** | Build a profile, connect a Stripe account, browse jobs, place bids, chat, mark work as delivered, request cancellation, open a dispute |
| **Admin**      | Resolve disputes, force-release or refund escrow, suspend users, view all contracts and payments                                       |

- **Audience:** IT and tech projects (development, design, etc.). No specific country or market. This is a demo or portfolio product.
- **Account checks:** no email verification and no ID/KYC checks. Stripe handles payout identity checks during Stripe Connect onboarding (test mode).
- **Cost to users:** free to sign up and use. The platform earns only from commission (§3.7).

---

## 3. MVP features

### 3.1 Accounts

- Sign up and log in with email and password
- Each account picks **one** role at signup: Freelancer or Employer (admins are never created through signup)
- Login gives one JWT access token (no refresh token yet, see decisions D-003). When it expires, the user logs in again. Logout happens in the browser.

### 3.2 Profiles

- **Freelancer profile:** name, bio, skills, hourly or expected rate, portfolio (links and/or items), location
- **Employer profile:** name or company, bio, location _(fields to confirm, Q2)_

### 3.3 Jobs (employer posts, freelancers bid)

- Employer creates a job with a title, description, budget (fixed), deadline, category, and attachments
- Freelancers browse and search open jobs
- Job states: `Open → In progress (hired) → Completed / Cancelled`, plus `Closed` if the employer closes it without hiring

### 3.4 Bids / proposals

- A freelancer submits a bid with a price, a delivery time, and a cover message
- One bid per freelancer per job. The freelancer can edit or withdraw it while the job is open _(Q3)_
- The employer views all bids and picks one. All other bids are marked as not selected

### 3.5 Contracts & escrow

- Accepting a bid creates a **contract** for the agreed price, which is a **single full payment**. There are no milestones.
- The employer must **fund the full amount** through Stripe before work begins. Until then, the contract is `Awaiting funding`.
- Funds are held by the platform. The freelancer has **no wallet**: money goes straight from escrow to their Stripe connected account.
- Contract states:
  `Awaiting funding → Active → Delivered → Completed (paid out)`
  plus side branches: `Cancelled (refunded)`, `Disputed → Resolved`.

### 3.6 Delivery, approval & payout

- The freelancer clicks **"Mark as delivered"**, which can include an optional message
- The employer either **approves** (money is released) or **requests changes** (the contract goes back to Active)
- **Auto-release:** if the employer does nothing for **7 days** after delivery, the funds are released automatically. An open dispute pauses this timer.
- Payout goes to the freelancer's Stripe connected account. The freelancer must **finish Stripe onboarding before they can bid**.

### 3.7 Commission

- **Both** the employer and the freelancer pay a platform commission, set when the contract is created
- Proposed model: the employer pays `price + employer fee` at funding, and the freelancer receives `price − freelancer fee` at payout _(percentages = Q6)_
- The fee breakdown is shown to both sides before the contract is accepted or funded

### 3.8 Real-time chat

- Chat exists **only inside a contract**, between that contract's employer and freelancer. There is no chat before hiring.
- Messages are real-time and kept **forever**
- File and image sharing in chat: **decide later** (Q7)

### 3.9 Notifications

- **In-app only**: the app sends no email or SMS
- Triggers include: new bid, bid accepted, contract funded, new chat message, work delivered, changes requested, payment released, refund issued, cancellation requested or accepted, and dispute opened or resolved

### 3.10 Admin panel

- Lists of users, jobs, contracts, and payments
- Dispute queue. For each dispute the admin can: release to the freelancer, refund the employer, or split the funds
- Suspend or ban a user

---

## 4. Out of scope (MVP)

- Ratings and reviews
- Protecting employers from poor-quality work, beyond the dispute and refund rules
- A wallet or stored balance for freelancers
- Milestones and partial payments
- Hourly or time-tracked contracts
- Blocking or flagging contact details shared in chat (off-platform deals)
- Sending email or SMS of any kind (verification, notifications)
- "Forgot password" / password reset
- Refresh tokens and "log out of all devices" (to be decided later)
- Employers searching for and inviting freelancers directly (only job post + bids)
- Real money: **Stripe test mode only**
- _Probably out of scope, to confirm (Q10): mobile app, video calls, multiple currencies, teams/agencies, subscriptions, AI matching_

---

## 5. Data (main entities)

| Entity                    | Key fields                                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User**                  | email (unique), password (hashed), full name, role, status (active/suspended), created_at                                                                |
| **FreelancerProfile**     | user, bio, skills[], rate, portfolio items, location, Stripe connected account id, payout-ready flag                                                     |
| **EmployerProfile**       | user, name/company, bio, location                                                                                                                        |
| **Job**                   | employer, title, description, budget, deadline, category, attachments[], status                                                                          |
| **Bid**                   | job, freelancer, price, delivery days, cover message, status (pending / accepted / rejected / withdrawn)                                                 |
| **Contract**              | job, employer, freelancer, agreed price, employer fee, freelancer fee, status, funded_at, delivered_at, auto_release_at, completed_at                    |
| **Payment / Transaction** | contract, type (charge / transfer-to-freelancer / refund / commission), amount, Stripe reference id, status, timestamps                                  |
| **Dispute**               | contract, opened_by, reason, evidence/notes, status (open / agreed / admin review / resolved), outcome (release / refund / split + amounts), resolved_at |
| **CancellationRequest**   | contract, requested_by, reason, status (pending / accepted / refused → dispute), created_at                                                              |
| **ProcessedStripeEvent**  | Stripe event id (unique), processed_at: used so each event is handled once                                                                               |
| **Message**               | contract, sender, text, (attachment — Q7), sent_at, read_at                                                                                              |
| **Notification**          | user, type, link/target, read flag, created_at                                                                                                           |

- Employers have **no wallet history screen** for the MVP. Each contract still keeps its own payment record for admin and audit use.
- Chat messages are kept forever.

---

## 6. Main flows

### 6.1 Happy path

1. The employer and freelancer each sign up.
2. The freelancer completes their profile and **must** connect Stripe (test mode) before bidding.
3. The employer posts a job.
4. The freelancer browses jobs and submits a bid.
5. The employer reviews bids and accepts one. A **contract is created** and the other bids are rejected.
6. The employer **pays the full amount plus their fee** through Stripe, and the funds are held in escrow. The contract becomes **Active**.
7. Both sides chat in real time inside the contract.
8. The freelancer **marks the work as delivered**.
9. The employer **approves**, or does nothing for 7 days and the payment auto-releases.
10. The platform transfers **price − freelancer fee** to the freelancer's Stripe account. The contract becomes **Completed**.

### 6.2 Changes requested

Delivered → the employer requests changes → Active → the freelancer re-delivers → (back to step 9).

### 6.3 Refund / cancel

See §7.

---

## 7. Edge cases & rules

| #   | Situation                                                                                                   | Rule                                                                                                                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Employer doesn't respond after delivery                                                                     | Auto-release to the freelancer after **7 days** (paused while a dispute is open)                                                                                                                                                                                                                                                      |
| E2  | Freelancer disappears or misses the deadline                                                                | Employer gets a **full refund**. _Trigger (employer request vs. automatic after X days past deadline) = Q11_                                                                                                                                                                                                                          |
| E3  | Employer never funds the contract                                                                           | Contract stays `Awaiting funding`. _Expire after X days and reopen the job? = Q12_                                                                                                                                                                                                                                                    |
| E4  | Disagreement over delivery (dispute)                                                                        | **Decided (Upwork/Fiverr style):** either side can open a dispute, which freezes auto-release. Both sides first try to agree between themselves (full release, full refund, or a split). If they can't, an **admin reviews the chat and delivery and decides**: release, refund, or split. _Length of the self-agreement window = Q4_ |
| E5  | Cancellation mid-project                                                                                    | **Decided (Fiverr style):** one side requests cancellation, the other accepts, and the employer gets a **full refund**. If the other side refuses, it becomes a dispute (E4). Cancelling before the work is funded is free.                                                                                                           |
| E6  | Payment fails or card is declined                                                                           | Contract stays `Awaiting funding` and the employer can retry. No work starts without funding.                                                                                                                                                                                                                                         |
| E7  | Freelancer's Stripe account becomes restricted after hiring (onboarding is already required before bidding) | The payout is held until the account is fixed, and the freelancer is notified                                                                                                                                                                                                                                                         |
| E8  | Commission on refunds                                                                                       | _Is the employer's fee refunded too? = Q14_                                                                                                                                                                                                                                                                                           |
| E9  | Duplicate or retried payment events                                                                         | Each Stripe event is processed **once only**. Money must never be released or refunded twice.                                                                                                                                                                                                                                         |
| E10 | User suspended mid-contract                                                                                 | _Q15_                                                                                                                                                                                                                                                                                                                                 |
| E11 | Chargeback/fraud                                                                                            | Use Stripe's standard protections and handle Stripe events properly. Detailed chargeback handling is not in the MVP (test mode).                                                                                                                                                                                                      |

---

## 8. Testing approach

A **mix** of the following:

- **Automated tests:** escrow state changes (every allowed and every blocked transition), commission math, auto-release timing, refund and dispute outcomes, role permissions (e.g., a freelancer can't approve their own delivery)
- **Stripe test mode, end to end:** fund with Stripe test cards (success, decline, 3-D Secure), release to a test connected account, refund
- **Manual scenario checklist:** happy path (§6.1), changes requested, auto-release, mutual cancel, dispute → admin split, declined card
- **Real-time chat:** two browsers or users messaging inside the same contract, and an outsider being blocked from reading it

**Critical invariants (proposed, confirm = Q16):**

1. Money is **never released without** employer approval, auto-release, or an admin decision.
2. Money is **never paid out twice**, and never both refunded and released.
3. For every contract, `funded = paid to freelancer + refunded + commission` (the books always balance).
4. Only the two parties on a contract (and admins) can see its chat.

---

## 9. Decisions log

| Date       | Decision                                                                     |
| ---------- | ---------------------------------------------------------------------------- |
| 2026-12-09 | Auto-release after **7 days** of employer silence following delivery         |
| 2026-12-09 | Freelancer must connect Stripe **before bidding**                            |
| 2026-12-09 | Dispute flow (E4) and mutual cancellation (E5) accepted as written           |
| 2026-12-09 | Freelancer disappears → full refund; declined card → contract stays unfunded |
| 2026-12-09 | Every Stripe event processed once only                                       |
| 2026-12-09 | Ratings & reviews **removed** from the MVP                                   |
| 2026-12-09 | One role per account (Q1). No email of any kind, no forgot-password          |
| 2026-12-09 | Auth = single JWT access token in localStorage, no refresh token (for now)   |

## 10. Open questions

| #   | Question                                                                                         | Suggested default                              |
| --- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| Q2  | Exact employer profile fields?                                                                   | Name/company, bio, location                    |
| Q3  | Can a freelancer edit or withdraw a bid?                                                         | Yes, while the job is open                     |
| Q4  | How long do the two sides get to agree before a dispute goes to the admin?                       | 3 days                                         |
| Q6  | Commission percentages for each side?                                                            | e.g., employer 5%, freelancer 10%              |
| Q7  | File and image sharing in chat?                                                                  | Decide later                                   |
| Q10 | Confirm out of scope: mobile app, video calls, multi-currency, teams, subscriptions, AI matching | All out                                        |
| Q11 | Missed deadline: automatic refund, or the employer must request it?                              | Employer requests it, with no automatic refund |
| Q12 | Unfunded contract expiry?                                                                        | 3 days, then the job reopens                   |
| Q14 | Is the employer's commission refunded on cancel or refund?                                       | Yes, a full refund including the fee           |
| Q15 | What happens to an active contract if a user is suspended?                                       | Freeze it, and the admin resolves it           |
| Q16 | Confirm the critical invariants in §8                                                            | Yes                                            |
| Q17 | Job budget: fixed amount only, or a range? Is the bid price allowed to differ from the budget?   | Fixed budget; the bid can differ               |
| Q18 | Can the employer reject all bids or close a job? Can they hire more than one freelancer per job? | Close yes; one hire per job                    |
