# HomeVault — System Architecture and Design

---

## 1. Architecture at a glance

```mermaid
flowchart LR
  subgraph Client["React SPA (Vite, TS)"]
    UI[Pages and components]
    RQ[TanStack Query]
    SSE[SSE stream reader]
  end

  subgraph API["Node + Express API (TS)"]
    MW[Middleware: auth, validate, rate-limit]
    MOD[Feature modules]
    AI[AI layer: gateway, pipelines, agent, tools]
    JOBS[Cron jobs]
  end

  subgraph Data["Data and external services"]
    MDB[(MongoDB Atlas: collections + Vector Search)]
    FS[(File storage: local / S3 / R2)]
    LLM[[LLM provider]]
    MAIL[[Email provider]]
  end

  UI --> RQ --> MW --> MOD
  SSE --> MW
  MOD --> MDB
  MOD --> FS
  MOD --> AI
  AI --> LLM
  AI --> MDB
  JOBS --> MDB
  JOBS --> AI
  JOBS --> MAIL
  MOD --> MAIL
```

**Style:** modular monolith. One API process, feature modules with clear boundaries, one AI layer that is the only code allowed to talk to LLM providers. This is deliberately simple. It is easy to explain and easy to deploy.

## 2. Component responsibilities

| Component | Responsibility |
|---|---|
| `client` | UI, forms, upload UX, chat UI with streaming, review screen, notifications |
| `server/modules/auth` | Register, login, logout, session, current user |
| `server/modules/appliances` | CRUD for appliances and warranty status computation |
| `server/modules/documents` | Upload, storage, document status, ingestion triggers, file download |
| `server/modules/chat` | Conversations, messages, SSE streaming endpoint |
| `server/modules/reminders` | Notification records, mute settings, reminder queries |
| `server/modules/drafts` | Service-request drafts: create, edit, approve, send |
| `server/ai/gateway` | Single interface to LLM and embedding providers, retries, timeouts, logging |
| `server/ai/pipelines` | Classification, extraction, manual ingestion |
| `server/ai/rag` | Retrieval and grounded answer generation |
| `server/ai/agent` | Tool-calling loop, tool registry, guardrails |
| `server/jobs` | Scheduled reminder scan, ingestion retry sweeper |
| `shared` | Zod schemas and TS types used on both sides |

## 3. Key flows

### 3.1 Upload and extraction (bill or warranty card)

```mermaid
sequenceDiagram
  participant U as User
  participant C as Client
  participant A as API
  participant S as Storage
  participant P as Pipeline
  participant L as LLM
  U->>C: choose file
  C->>A: POST /api/documents (multipart)
  A->>A: validate type, size, magic bytes
  A->>S: store file (private key)
  A->>A: create Document {status: queued}
  A-->>C: 202 {documentId}
  A->>P: enqueue processing (in-process async)
  P->>L: classify (small model, first page or text)
  P->>L: extract with JSON schema
  P->>P: zod validate, repair up to 2x, sanity checks
  P->>A: save ExtractionResult {status: needs_review}
  C->>A: poll or SSE GET /api/documents/:id
  A-->>C: extraction + confidence
  U->>C: review and edit
  C->>A: POST /api/documents/:id/confirm {fields}
  A->>A: create or attach Appliance + Warranty + schedule reminders
```

Document status machine: `queued -> processing -> needs_review -> confirmed` or `-> failed` (retryable).

### 3.2 Manual ingestion

`queued -> parsing -> chunking -> embedding -> indexed` or `-> failed`. Steps run in an async worker function in-process. State is persisted after each step so a crash resumes or retries safely. Details in `AI_SYSTEM_DESIGN.md`.

### 3.3 Chat (RAG plus tools) with streaming

1. Client opens `POST /api/chat/:applianceId/stream` with `{conversationId?, message}`. Response is `text/event-stream`.
2. Server saves the user message, loads recent history, runs the agent loop (retrieve, optionally call tools, generate).
3. Server emits SSE events: `token`, `citation`, `tool_status`, `done`, `error`.
4. Server saves the assistant message with citations and usage metadata.

### 3.4 Reminder agent (scheduled)

Daily at 09:00 IST (configurable) the job scans warranties whose end date is exactly 30, 7, or 1 days away. For each, it inserts a `Reminder` using a unique index on `(warrantyId, offsetDays)`. If the insert succeeds it creates an in-app notification and sends an email. If the insert fails with a duplicate key, it skips. The notification includes an action: "Draft service request".

### 3.5 Service-request draft (HITL)

User or reminder triggers draft creation. The agent calls `get_appliance_details`, `get_warranty_status`, and `get_invoice_reference`, then writes subject and body. Draft is saved as `status: draft`. User edits, then clicks Send. Only the Send endpoint calls the mailer. Status becomes `sent` and the send is audit-logged.

## 4. Data model (MongoDB)

All user-owned collections include `userId: ObjectId` and are always queried with it.

### users
```ts
{
  _id, email (unique, lowercased), passwordHash, name,
  timezone: string,            // default "Asia/Kolkata"
  settings: { remindersEnabled: boolean, reminderOffsets: number[] }, // default [30,7,1]
  llmBudget: { dayKey: "YYYY-MM-DD", tokensUsed: number },
  createdAt, updatedAt
}
```

### appliances
```ts
{
  _id, userId,
  name, brand, model, serialNumber, category,   // category enum: ac, washing_machine, fridge, tv, ...
  purchase: { date: Date|null, seller: string|null, amount: number|null, currency: "INR", invoiceNumber: string|null },
  warranty: {
    durationMonths: number|null,
    startDate: Date|null,
    endDate: Date|null,
    endDateSource: "printed" | "derived" | "manual" | null,
    terms: string|null
  },
  remindersMuted: boolean,
  createdAt, updatedAt
}
// indexes: {userId:1, "warranty.endDate":1}, {userId:1, brand:1, model:1}, text index on name/brand/model
```

Warranty status is computed at read time from `endDate` and `now`: `unknown | active | expiring_soon | expired`. Do not store it.

### documents
```ts
{
  _id, userId, applianceId: ObjectId|null,
  kind: "invoice" | "warranty_card" | "manual" | "other",
  originalName, mimeType, sizeBytes,
  storageKey,                           // never a public URL
  status: "queued"|"processing"|"needs_review"|"confirmed"|"parsing"|"chunking"|"embedding"|"indexed"|"failed",
  failure: { step: string, message: string, at: Date } | null,
  extraction: {                         // for invoice / warranty_card
    data: ExtractionData,               // see shared schema
    confidence: Record<string, number>,
    promptVersion: string, model: string
  } | null,
  manualStats: { pages: number, chunks: number } | null,
  createdAt, updatedAt
}
// indexes: {userId:1, applianceId:1}, {userId:1, status:1}
```

### chunks (vector store)
```ts
{
  _id, userId, applianceId, documentId,
  text: string, page: number, section: string|null, chunkIndex: number,
  tokenCount: number,
  embedding: number[],                  // dimension = EMBEDDING_DIM
  embeddingModel: string,
  createdAt
}
// Atlas Vector Search index "chunks_vector" (see AI_SYSTEM_DESIGN.md)
```

### conversations and messages
```ts
conversations: { _id, userId, applianceId|null, title, createdAt, updatedAt }
messages: {
  _id, conversationId, userId, role: "user"|"assistant"|"tool",
  content: string,
  citations: [{ chunkId, documentId, page, snippet }],
  toolCalls: [{ name, args, resultSummary }],
  usage: { inputTokens, outputTokens, costUsd, model, latencyMs, promptVersion },
  createdAt
}
// index: {conversationId:1, createdAt:1}
```

### reminders (notifications)
```ts
{
  _id, userId, applianceId, warrantyKey: string,  // = applianceId + ":" + endDateISO
  offsetDays: 30|7|1, dueOn: Date,
  channel: { inApp: boolean, emailSentAt: Date|null },
  readAt: Date|null, createdAt
}
// UNIQUE index: {warrantyKey:1, offsetDays:1}  -> idempotency
```

### drafts (service requests)
```ts
{
  _id, userId, applianceId,
  issueDescription, subject, body, toEmail: string|null,
  attachmentDocumentIds: ObjectId[],
  status: "draft"|"approved"|"sent"|"discarded",
  sentAt: Date|null, createdByAgent: boolean, createdAt, updatedAt
}
```

### llm_logs
```ts
{
  _id, userId, requestId, task: "classify"|"extract"|"embed"|"rag_answer"|"agent_step"|"draft_email",
  provider, model, promptVersion,
  inputTokens, outputTokens, costUsd, latencyMs,
  status: "ok"|"error"|"validation_failed"|"retried",
  error: string|null, createdAt
}
// TTL index optional (e.g. 90 days). Never store raw document text or full prompts containing PII by default.
```

## 5. API specification (REST, JSON)

Base path `/api`. All routes except auth require a valid session cookie. All inputs validated with Zod. Errors use the envelope in section 6.

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register` | Create account |
| POST | `/auth/login` | Login, sets cookie |
| POST | `/auth/logout` | Clear cookie |
| GET | `/auth/me` | Current user |
| GET | `/appliances` | List (query: status, category, q, sort) |
| POST | `/appliances` | Create manually |
| GET | `/appliances/:id` | Detail with documents |
| PATCH | `/appliances/:id` | Update |
| DELETE | `/appliances/:id` | Delete with cascade |
| POST | `/documents` | Upload (multipart: file, optional applianceId, optional kindHint) |
| GET | `/documents/:id` | Status and extraction result |
| POST | `/documents/:id/confirm` | Confirm reviewed fields, create or attach appliance |
| POST | `/documents/:id/retry` | Retry failed processing |
| GET | `/documents/:id/file` | Authorised file stream |
| DELETE | `/documents/:id` | Delete document and its chunks |
| GET | `/conversations?applianceId=` | List conversations |
| GET | `/conversations/:id/messages` | Message history |
| POST | `/chat/stream` | SSE chat (body: applianceId, conversationId?, message) |
| GET | `/reminders` | List notifications (query: unread) |
| POST | `/reminders/:id/read` | Mark read |
| POST | `/drafts` | Create draft (agent-assisted; body: applianceId, issueDescription) |
| GET | `/drafts/:id` | Get draft |
| PATCH | `/drafts/:id` | Edit subject/body/to |
| POST | `/drafts/:id/send` | Approve and send (the only send path) |
| GET | `/me/export` | Export all data |
| DELETE | `/me` | Delete account and all data |
| GET | `/admin/llm-usage` | Own LLM usage summary (dev dashboard) |

SSE event format:
```
event: token        data: {"text":"..."}
event: citation     data: {"chunkId":"...","page":31,"documentId":"..."}
event: tool_status  data: {"name":"search_manual","state":"running|done"}
event: done         data: {"messageId":"...","usage":{...}}
event: error        data: {"code":"...","message":"..."}
```

## 6. Conventions

**Error envelope**
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Human readable", "details": [ ... ], "requestId": "..." } }
```
Codes: `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `RATE_LIMITED`, `BUDGET_EXCEEDED`, `UPLOAD_REJECTED`, `AI_UNAVAILABLE`, `INTERNAL`.

**Pagination:** `?limit=20&cursor=<id>`.

**IDs and dates:** ObjectId strings; dates ISO 8601 UTC; render in user timezone on the client.

**Money:** store amount as number in major units with `currency`; INR default.

## 7. Security design

- **Passwords:** argon2id (or bcrypt cost 12). Never log them.
- **Sessions:** JWT in `httpOnly`, `Secure`, `SameSite=Lax` cookie; short expiry (e.g. 7 days) with rotation; CSRF protection for state-changing routes (SameSite plus a CSRF header check).
- **Authorisation:** every query includes `userId` from the session. A shared helper `scoped(Model, userId)` enforces this. Tests must try cross-user access and expect 404.
- **Uploads:** allow-list MIME types, verify magic bytes, size cap, random storage keys, no direct static serving, antivirus optional. Strip EXIF GPS from images before storing if you generate derivatives.
- **Rate limiting:** global limiter plus tighter limits on `/auth/*`, `/documents`, `/chat/stream`.
- **Headers:** `helmet`, strict CORS to the client origin only.
- **Secrets:** only in environment variables; `.env` is git-ignored; `.env.example` is committed.
- **LLM-specific:** see "Guardrails" in `AI_SYSTEM_DESIGN.md` (untrusted input handling, server-injected `userId`, tool allow-list, output validation).
- **Privacy:** export and delete endpoints; minimal logging of document text; clear README note on what is sent to the LLM provider.

## 8. Background jobs

| Job | Schedule | Behaviour |
|---|---|---|
| `warrantyReminderScan` | daily 09:00 in user timezone (run hourly and filter by user tz for correctness, or daily in IST for MVP) | Create reminders idempotently, send email, mark `emailSentAt` |
| `ingestionSweeper` | every 5 min | Retry documents stuck in a transient state longer than 10 min, up to 3 attempts |
| `budgetReset` | implicit | Budget uses a `dayKey` so no reset job is needed |

Implementation: `node-cron` triggers the job functions. Each function is idempotent and safe to run twice. If you later scale to multiple instances, move to BullMQ or Agenda with locking.

## 9. File storage

An adapter interface keeps the rest of the code independent of where files live:

```ts
interface StorageAdapter {
  put(key: string, data: Buffer | Readable, meta: { mimeType: string }): Promise<void>;
  get(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
}
```
Implementations: `LocalDiskStorage` (dev), `S3Storage` (prod, S3 or R2). Keys look like `users/{userId}/{documentId}/{random}.{ext}`.

## 10. Environment variables (`.env.example`)

```
NODE_ENV=development
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
MONGODB_URI=
JWT_SECRET=
COOKIE_SECURE=false

STORAGE_DRIVER=local            # local | s3
STORAGE_LOCAL_DIR=./.data/uploads
S3_BUCKET=
S3_REGION=
S3_ENDPOINT=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

LLM_PROVIDER=gemini             # gemini | anthropic | openai
LLM_API_KEY=
LLM_MODEL_CHAT=                 # set to a current model id from your provider
LLM_MODEL_FAST=                 # cheaper model for classification
LLM_MODEL_EXTRACT=
EMBEDDING_PROVIDER=gemini
EMBEDDING_API_KEY=
EMBEDDING_MODEL=
EMBEDDING_DIM=768               # MUST match the Atlas vector index

RAG_TOP_K=6
RAG_MIN_SCORE=0.55              # tune with your eval set
AGENT_MAX_STEPS=5
USER_DAILY_TOKEN_BUDGET=200000
MAX_UPLOAD_MB=15
MAX_MANUAL_PAGES=300

SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM="HomeVault <no-reply@example.com>"
REMINDER_CRON="0 9 * * *"
APP_TIMEZONE=Asia/Kolkata
```
Config is parsed once at startup with Zod; the app refuses to start with invalid config.

## 11. Deployment

| Piece | Option | Notes |
|---|---|---|
| Web | Vercel / Netlify | Build `client`, set `VITE_API_URL` |
| API | Render / Railway / Fly.io | Needs a long-running process for cron and SSE; free-tier sleeping breaks cron, so use a paid hobby tier or an external scheduler hitting a protected `/internal/run-reminders` endpoint |
| DB | MongoDB Atlas (M0 free works for demo) | Create Vector Search index after first chunks exist |
| Files | Cloudflare R2 or S3 | Private bucket |
| CI | GitHub Actions: lint, typecheck, test, build | Required before merge |

## 12. Scaling notes (for interviews)

- Move ingestion to a real queue (BullMQ + Redis) with worker processes.
- Add hybrid retrieval (Atlas Search BM25 plus vector) with reciprocal rank fusion.
- Cache embeddings by content hash to avoid re-embedding duplicates.
- Add per-tenant sharding or index partitioning only if data size demands it.
- Move SSE to a dedicated service or use WebSockets if fan-out grows.

## 13. Architecture decision records (short)

| # | Decision | Reason |
|---|---|---|
| ADR-1 | Modular monolith | One dev, one deploy, easy to explain |
| ADR-2 | Atlas Vector Search, not a separate vector DB | Same DB, transactional metadata, fewer moving parts |
| ADR-3 | LLM gateway abstraction | Provider swap, uniform logging and retries |
| ADR-4 | Human review before saving extracted data | LLMs misread numbers; trust is the product |
| ADR-5 | HITL for sending email | Side effects must be user-approved |
| ADR-6 | `userId` injected server-side into tools | Prevents cross-tenant leaks via prompt injection |
| ADR-7 | node-cron plus idempotent jobs for MVP | No Redis dependency; upgrade path documented |
| ADR-8 | Compute warranty status at read time | Avoids stale state and needing a status-update job |
