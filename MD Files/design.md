# HomeVault — Design Specification (UI/UX)

For the coding agent: follow this file for every frontend task. Use Tailwind and shadcn/ui components; do not invent new visual styles.

---

## 1. Design principles

1. **Calm and trustworthy.** This app holds important documents. Clean, quiet, no visual noise.
2. **Show the facts first.** Warranty status and dates are the headline of every appliance.
3. **AI is visible but humble.** Always show sources and confidence; always allow editing.
4. **One primary action per screen.**
5. **Mobile-first.** Users will photograph bills from a phone. Everything must work at 375 px width.
6. **Never leave the user wondering.** Every async task shows status; every empty state teaches the next step.

## 2. Information architecture

```
/login, /register
/                      Dashboard (appliance list)
/upload                Upload flow (also a modal from dashboard)
/documents/:id/review  Extraction review
/appliances/:id        Appliance detail (tabs: Overview, Documents, Chat)
/appliances/:id/chat   Chat (same as tab, deep-linkable)
/drafts/:id            Service request editor
/notifications         Reminders
/settings              Profile, reminder preferences, export, delete account
/dev/llm-usage         Developer usage page (hidden in production)
```

Navigation: top bar with logo, search, notification bell (unread count), user menu. On mobile: bottom nav with Home, Upload (centre, prominent), Alerts, Settings.

## 3. Design tokens

Use Tailwind config tokens; define as CSS variables for light and dark.

**Colour (light):**
| Token | Value | Use |
|---|---|---|
| `--bg` | `#F8FAFC` | page background |
| `--surface` | `#FFFFFF` | cards |
| `--border` | `#E2E8F0` | dividers |
| `--text` | `#0F172A` | primary text |
| `--muted` | `#64748B` | secondary text |
| `--primary` | `#0F766E` (teal 700) | primary actions, links |
| `--primary-fg` | `#FFFFFF` | text on primary |
| `--success` | `#15803D` | Active warranty |
| `--warning` | `#B45309` | Expiring soon |
| `--danger` | `#B91C1C` | Expired, destructive |
| `--info` | `#1D4ED8` | AI-related highlights, citations |

Dark mode: invert surfaces (`--bg #0B1220`, `--surface #111A2C`), keep semantic colours but lighten for contrast. Verify AA contrast.

**Typography:** Inter (system fallback). Scale: 12 / 14 / 16 (base) / 18 / 20 / 24 / 30. Headings semibold; body regular; numbers and IDs use `font-variant-numeric: tabular-nums`; serial/model numbers in a monospace style.

**Spacing:** 4 px grid (Tailwind default). Card padding 16–24 px. Page max width 1100 px, centred; chat column max width 720 px.

**Radius and elevation:** `rounded-xl` for cards, `rounded-lg` for inputs and buttons; shadows subtle (`shadow-sm`), borders preferred over heavy shadows.

**Motion:** 150–200 ms ease-out; respect `prefers-reduced-motion`.

## 4. Core components

Use shadcn/ui primitives: Button, Input, Textarea, Select, Dialog, Sheet, Tabs, Badge, Card, Tooltip, Toast (sonner), Skeleton, Progress, DropdownMenu, Form (react-hook-form + zod resolver).

Custom components to build:

| Component | Description |
|---|---|
| `WarrantyBadge` | Pill with colour and text: `Active · 14 months left`, `Expiring · 7 days`, `Expired`, `Unknown`. Always includes an icon plus text, never colour alone |
| `ApplianceCard` | Category icon, name, brand + model, `WarrantyBadge`, purchase date, small progress bar of warranty elapsed |
| `ConfidenceField` | Form field plus a small indicator: high (no indicator), medium (amber dot, "Check this"), missing (red outline, "Not found") |
| `UploadDropzone` | Drag and drop, click to pick, camera capture on mobile (`accept="image/*,application/pdf" capture` optional), shows file type and size rules |
| `ProcessingStatus` | Stepper showing pipeline stages with the active one animated |
| `ChatMessage` | User bubble (right) and assistant message (left, no bubble, full width). Supports markdown, citation chips |
| `CitationChip` | Small `[1] p.31` chip; hover or tap opens a popover with the source snippet and a link to the page |
| `ToolStatusLine` | Small muted line while the agent works: "Searching manual…", "Checking warranty…" |
| `NotificationItem` | Icon, message, time, primary action button ("Draft service request"), read state |
| `DraftEditor` | Subject input, body textarea, attachment list, "Send" button with a confirm dialog |
| `EmptyState` | Illustration or icon, one sentence, one primary button |
| `AiDisclaimer` | One-line muted text under chat input: "AI can make mistakes. Check the cited pages." |

## 5. Screens

### 5.1 Dashboard
- Header: "Your appliances" with count, `Upload` primary button.
- Summary strip: three small stats: **Active**, **Expiring soon**, **Expired**. Clicking filters the list.
- Filters: search, category select, status chips. Sort: soonest expiry (default), recently added, name.
- Grid of `ApplianceCard` (1 column mobile, 2 tablet, 3 desktop).
- **Empty state:** "Add your first bill. We'll read it and track the warranty for you." plus Upload button.
- **Loading:** 6 skeleton cards.

### 5.2 Upload flow
1. Dropzone with document type choice (segmented control): *Bill / Warranty card / Manual / Not sure (auto-detect)*.
2. After selection: filename, size, progress bar.
3. Processing: `ProcessingStatus` (Uploading → Reading document → Extracting details). Typical wait under 15 s; show an estimate. User may leave the page; processing continues, and a toast links back when ready.
4. For manuals: ask "Which appliance is this for?" (select existing or create new) before upload.

### 5.3 Extraction review
Two-column layout on desktop: **left** document preview (image or PDF page, zoomable), **right** editable form. On mobile: preview collapses into a "View document" sheet.

- Fields grouped: *Product* (name, brand, model, serial, category), *Purchase* (date, seller, amount, invoice no.), *Warranty* (duration in months, end date). End date shows a small "calculated from purchase date" hint when derived.
- `ConfidenceField` on each. A banner on top: "We found most details. Please check the 2 highlighted fields."
- Primary button: **Save appliance**. Secondary: **Discard**. Duplicate hint appears as an inline card if a likely match exists: "Looks like your LG washing machine. Attach to it instead?"
- Validation errors inline in plain language.

### 5.4 Appliance detail
- Header: name, brand + model, `WarrantyBadge`, actions menu (Edit, Mute reminders, Delete).
- Warranty timeline: a horizontal bar from purchase to end date with "today" marker and days remaining.
- Tabs:
  - **Overview:** key details list (copy buttons on model and serial), purchase info, warranty terms.
  - **Documents:** list of files with type badge, status (manual: Indexed / Processing / Failed + Retry), view and download, add document.
  - **Chat:** see 5.5.
- Sticky action on mobile: **Ask about this appliance**.

### 5.5 Chat
- Header shows appliance name and "Answers from: {manual filename}" (or a warning chip if no manual indexed).
- Suggested prompts when empty (editable per category), e.g. for washing machine: "What does error E4 mean?", "How do I clean the filter?", "What's the warranty on the motor?".
- Streaming: tokens appear progressively; auto-scroll unless the user scrolled up; stop button while streaming.
- Citations: chips inline; sources list under the message.
- Abstention message styled with an info icon and calm text, plus helpful buttons: "Upload manual", "Draft service request".
- Input: multi-line, Enter to send, Shift+Enter newline, disabled while streaming (with Stop).
- Error state: inline retry on the failed message.
- Always show `AiDisclaimer`.

### 5.6 Notifications
List grouped by Today, This week, Earlier. Each item: bold appliance name, message ("Warranty ends in 7 days"), time, buttons: **Draft service request**, **View appliance**. Mark all as read.

### 5.7 Service-request draft
- Shows "To" (editable email), Subject, Body, Attachments (invoice, auto-attached, removable).
- A clear banner: "Review this draft. Nothing is sent until you press Send."
- **Send** opens a confirm dialog summarising recipient and attachments. After sending: success toast and status `Sent` on the draft.

### 5.8 Settings
Profile; reminder toggle and offsets (30/7/1 checkboxes); timezone; Export my data; Delete my account (typed confirmation); AI usage note.

## 6. Key interaction states (every screen must define)

| State | Rule |
|---|---|
| Loading | Skeletons, not spinners, for lists and cards; spinner only inside buttons |
| Empty | Friendly sentence + single primary action |
| Error | Plain language, what happened, what to do, retry button |
| Success | Toast, non-blocking |
| Destructive | Confirm dialog with explicit consequence ("This deletes 3 documents and the chat history") |
| Offline / slow | Toast and retry; do not lose typed input |

## 7. Microcopy guidelines

- Plain, kind, specific. "We couldn't read the serial number. Please check it." not "Extraction error 422".
- Dates shown like `12 Mar 2025`; relative text beside it where useful ("in 7 days").
- Currency with the `₹` symbol and Indian grouping (`₹45,990`).
- AI-related text: say "We found" and "Please check", not "Our AI is certain".
- Avoid jargon (embedding, RAG, vector) in the UI.

## 8. Accessibility checklist

- Colour contrast AA minimum; status never conveyed by colour alone.
- All interactive elements keyboard reachable; visible focus ring (`ring-2 ring-primary`).
- Form inputs have labels; errors tied with `aria-describedby`.
- Chat stream container uses `aria-live="polite"`; announce completion, not every token.
- Dialogs trap focus and restore it on close.
- Touch targets at least 44 px.
- Images and icons have alt text or `aria-hidden` as appropriate.

## 9. Responsive rules

| Breakpoint | Layout |
|---|---|
| under 640 px | Single column, bottom nav, review screen stacked with preview in a sheet |
| 640–1024 px | Two-column cards, side-by-side review at 900 px and above |
| over 1024 px | Three-column cards, review split view, chat max width 720 px centred |

## 10. Frontend implementation notes

- Data fetching with TanStack Query; query keys like `["appliances", filters]`, `["appliance", id]`, `["documents", id]`.
- Poll document status every 2 s while `processing`, then stop.
- SSE: use `fetch` with a `ReadableStream` reader (since `EventSource` cannot POST) and parse events.
- Form validation reuses Zod schemas from `shared`.
- Never store tokens in localStorage; rely on the httpOnly cookie.
- Folder per feature under `client/src/features/<feature>/` with `components/`, `hooks/`, `api.ts`.
