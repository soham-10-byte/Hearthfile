# HomeVault — 2-Minute Demo Script & Feature Walkthrough

Use this guide when recording your walkthrough video or demonstrating the live app.

---

## Demo Account Credentials (Synthetic Seeded Data)
Run `npm run seed` first, then sign in at `/login`:
- **Email:** `demo@homevault.app`
- **Password:** `Password123!`

---

## 2-Minute Walkthrough Flow

1. **[0:00 – 0:25] Dashboard & Warranty Tracking (`/`)**
   - Show the 8 seeded household appliances sorted by soonest expiry.
   - Click the **Expiring soon** summary card to filter (`Daikin 1.5 Ton 5 Star Inverter Split AC` — 7 days left; `Kent Water Purifier` — 18 days left).
   - Toggle Dark/Light mode cleanly in the top bar.

2. **[0:25 – 0:55] AI Bill Extraction & Human Review (`Upload Document` -> `/documents/:id/review`)**
   - Click **Upload Document**, pick `Bill / Invoice`, drop a sample invoice image/PDF.
   - Show the staged async status indicator, followed by the split-view **Extraction Review** screen (`ConfidenceField` highlights, calculated warranty end date).
   - Edit a field if needed and click **Confirm & Save Appliance** (nothing is saved to MongoDB appliances until confirmed).

3. **[0:55 – 1:25] Grounded RAG Chat & Citations (`/appliances/:id` -> `Ask Assistant` tab)**
   - Open `LG 7kg 5 Star Front Load Washing Machine`.
   - Show the **Documents & Manuals** tab (`LG_FHM1207ZDL_User_Manual.pdf` marked `Indexed`, plus excerpt search bar).
   - Switch to **Ask Assistant** and ask: *"What does error E18 mean and how do I clean the drain pump filter?"*
   - Point out the live `tool_status` indicator (`Searching appliance manual...`), streamed answer tokens, clickable `[1]` citation popover (`Page 15`), and the AI disclaimer.
   - Ask an off-manual question (e.g., *"How much does a replacement cost?"*) to demonstrate clean similarity-threshold abstention (`RAG_MIN_SCORE = 0.62`).

4. **[1:25 – 1:50] Proactive Reminders & Human-Approved Service Draft (`/notifications` -> `/drafts`)**
   - Open the Notification Bell (or `/notifications`) showing the `7 days remaining` alert on the Daikin Split AC with its maintenance tip.
   - Click **Draft Service Request** -> inspect `/drafts`.
   - Show the pre-populated brand email, invoice attachment indicator, edit subject/body, and show the explicit **Approve & Send Email** confirmation modal (proving zero emails ever dispatch autonomously).

5. **[1:50 – 2:00] Privacy & AI Observability (`/settings` & `/admin/llm-usage`)**
   - Open `/admin/llm-usage` to show live gateway calls, token budgets, `p50`/`p95` latencies, and abstain metrics.
   - Open `/settings` to show JSON data export (`GET /api/user/export`) and cascade account deletion.
