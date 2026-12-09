# FreelanceHub: Design Plan

> Agreed 2026-12-09 (decision D-010). Each slice builds only the pages it needs, in this style.

## Look and feel

- **Style:** clean modern SaaS (think Linear, Contra, Stripe Dashboard). The product promise is "your money is safe", so the UI should feel calm, trustworthy and clear about money.
- **UI kit:** shadcn/ui (Radix, "Nova" preset), Geist font, lucide icons.
- **Colours:** neutral base + **emerald** accent (`--primary`). Red only for destructive actions, amber for "waiting".
- **Light + dark mode:** toggle in every header. The choice is saved, and it follows the system by default.
- **Shapes:** cards with rounded corners, 1px borders, soft shadows, lots of white space.
- **Feedback:** a toast after every action. Field errors under the input. **A confirm dialog with the amount breakdown before any money moves.**
- **States:** skeleton loaders, and empty states with an icon, one sentence and a button.
- **Status badge colours (the same everywhere):** Awaiting funding = amber, Active = blue, Delivered = violet, Completed = emerald, Disputed = red, Cancelled = grey.
- **Signature component, the escrow tracker:** `Hired → Funded → In progress → Delivered → Released`, shown on every contract.
- **Mobile:** the sidebar becomes a ☰ sheet, and the contract page splits into Chat / Details tabs.

## App shell (logged in)

Left sidebar (by role) + top bar (theme toggle, 🔔 notifications from Slice 6, avatar menu with Log out).

| Role       | Sidebar                                                                    |
| ---------- | -------------------------------------------------------------------------- |
| Freelancer | Dashboard · Find work · My bids · Contracts · Messages · Payouts · Profile |
| Employer   | **+ Post a job** · Dashboard · My jobs · Contracts · Messages · Profile    |
| Admin      | Overview · Disputes · Users · Contracts                                    |

Items for later slices are shown greyed out with a "Soon" badge.

## Pages

| Page                                       | Who        | Slice | Notes                                                                                                                                                                                     |
| ------------------------------------------ | ---------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing `/`                                | public     | 2 ✅  | Hero + product preview, guarantees strip, before/after, how it works (tab per role), escrow lifecycle, features, fees (example rates until Q6), FAQ, final call to action. No fake proof. |
| Sign up / Log in                           | public     | 2 ✅  | Split screen: form + dark brand panel. Role cards at signup; `?role=` preselects.                                                                                                         |
| Dashboard                                  | all        | 2 ✅  | Greeting, 4 stat cards per role, getting-started checklist, recent activity. Real numbers arrive with later slices.                                                                       |
| Profile edit + public profile              | all        | 3     | Header (initials avatar, name, rate, location), skill chips, bio, portfolio links.                                                                                                        |
| Post a job                                 | employer   | 3     | **One long page**: title, category, description, budget, deadline (attachments in Slice 9).                                                                                               |
| My jobs                                    | employer   | 3     | Tabs: Open · In progress · Closed, with a bid count.                                                                                                                                      |
| Find work + Job detail                     | freelancer | 3–4   | Search and filters. Job cards. Detail page with a sticky bid card and a live "you'll receive" amount. **Login required** (no public job board).                                           |
| Payouts                                    | freelancer | 4     | Stripe connection status, payouts list.                                                                                                                                                   |
| My bids                                    | freelancer | 4     | Tabs: Pending · Accepted · Not selected · Withdrawn.                                                                                                                                      |
| Bids on a job                              | employer   | 4–5   | Bid cards. **Hire** opens a confirm dialog with the fee breakdown.                                                                                                                        |
| Contracts list                             | all        | 5     | Tabs by status. Each row shows the next action ("Fund now", "Review delivery").                                                                                                           |
| **Contract detail**                        | both sides | 5–8   | Header + escrow tracker. Left: real-time chat. Right: payment summary, deadline, role/status actions, activity. Cancel and dispute open in a side panel (split slider).                   |
| Messages inbox                             | all        | 6     | Conversation list + the same chat component.                                                                                                                                              |
| Notifications                              | all        | 6     | 🔔 popover with unread count.                                                                                                                                                             |
| Admin overview, disputes, users, contracts | admin      | 9     | KPI cards, dispute queue + decision panel, tables with search, suspend user.                                                                                                              |
| 404                                        | all        | 2 ✅  |                                                                                                                                                                                           |
