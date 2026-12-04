# HomeVault

HomeVault is a privacy-first web application where households store purchase bills, warranty cards, and appliance user manuals. AI extracts key facts for human review, answers troubleshooting questions strictly grounded in indexed manuals with page citations (or abstains cleanly), sends proactive idempotent reminders before warranties expire, and drafts human-in-the-loop manufacturer service requests.

---

## Architecture

```text
+---------------------+       HTTP/SSE       +----------------------------------+
|   React Client      | <------------------> |        Express API Server        |
| (Vite, TS, Tailwind)|   (httpOnly cookie)  |  (TS, Zod, Mongoose, RateLimit)  |
+---------------------+                      +----------------+-----------------+
                                                              |
        +-----------------------------------------------------+-----------------------------------+
        |                                                     |                                   |
        v                                                     v                                   v
+---------------+                                  +---------------------+             +--------------------+
| Private File  |                                  |  MongoDB + Vector   |             |    LLM Gateway     |
| Storage       |                                  |  Search (Scoped)    |             |  (ai/gateway only) |
| (Local / S3)  |                                  |  - Appliances       |             |  - Classify        |
+---------------+                                  |  - Documents        |             |  - Extract + Repair|
                                                   |  - Chunks (768-dim) |             |  - Embeddings      |
                                                   |  - Reminders/Drafts |             |  - Agent Tools/RAG |
                                                   |  - llm_logs         |             +---------+----------+
                                                   +---------------------+                       |
                                                                                                 v
                                                                                       +--------------------+
                                                                                       | Gemini Provider    |
                                                                                       | (or MockGateway)   |
                                                                                       +--------------------+
```

### Workspaces
- `client/` — React 18 SPA (Vite, TypeScript, Tailwind CSS tokens, TanStack Query, React Router)
- `server/` — Node.js + Express REST & SSE API (Mongoose, `node-cron`, Nodemailer, `pdf-parse`, `file-type`)
- `shared/` — Shared Zod schemas and TypeScript DTOs (`@homevault/shared`)
- `evals/` — Golden datasets and automated evaluation runners (`extraction`, `rag`, `abstention`)
- `e2e/` — Playwright end-to-end smoke test suite

---

## Quickstart

### Prerequisites
- Node.js 20+
- MongoDB 6+ running locally (`mongodb://localhost:27017`) or MongoDB Atlas

### Setup & Run
```bash
# 1. Install dependencies across all workspaces
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Start both server (port 4000) and client (port 5173)
npm run dev
```

### Environment Variables
| Variable | Default | Description |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/homevault` | MongoDB connection string |
| `JWT_SECRET` | *(required, ≥16 chars)* | HMAC signing secret for `hv_session` httpOnly cookies |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `STORAGE_DRIVER` | `local` | Private file storage backend (`local` or `s3`) |
| `LLM_PROVIDER` | `gemini` | Active gateway provider (`gemini`) |
| `LLM_API_KEY` | `""` | Provider API key (when empty outside tests, falls back to `MockGateway`) |
| `LLM_MODEL_CHAT` | `gemini-1.5-flash` | Model ID for RAG answers & agent orchestration |
| `LLM_MODEL_FAST` | `gemini-1.5-flash-8b` | Cheapest model ID for classification & query rewrite |
| `LLM_MODEL_EXTRACT` | `gemini-1.5-flash` | Multimodal model ID for structured bill extraction |
| `EMBEDDING_MODEL` | `text-embedding-004` | Embedding model ID (`EMBEDDING_DIM=768`) |
| `RAG_TOP_K` | `6` | Maximum chunks retrieved per query |
| `RAG_MIN_SCORE` | `0.62` | Minimum similarity score threshold before abstaining |
| `AGENT_MAX_STEPS` | `5` | Hard cap on agent tool-calling steps per request |
| `USER_DAILY_TOKEN_BUDGET` | `200000` | Daily per-user token budget limit (`429 BUDGET_EXCEEDED`) |
| `MAX_UPLOAD_MB` | `15` | Maximum upload size in MB |
| `MAX_MANUAL_PAGES` | `300` | Maximum PDF pages accepted during manual ingestion |
| `REMINDER_CRON` | `"0 9 * * *"` | Cron schedule for warranty expiry notifications |
| `INTERNAL_CRON_SECRET` | `""` | Shared `x-cron-secret` header for external `/api/internal/run-reminders` |
| `SERVE_STATIC` | `false` | Set `true` to serve `client/dist` directly from Express |
| `CLERK_PUBLISHABLE_KEY` | `""` | Clerk Publishable Key for backend token validation (optional) |
| `CLERK_SECRET_KEY` | `""` | Clerk Secret Key for Express `@clerk/express` middleware (optional) |
| `VITE_CLERK_PUBLISHABLE_KEY` | `""` | Clerk Publishable Key exposed to React SPA (`<ClerkProvider>`) |

---

## Verification & Scripts

```bash
npm run typecheck    # Strict TypeScript checks across shared, server, client
npm run lint         # ESLint including no-restricted-imports outside ai/gateway
npm test             # Vitest unit, security, and API integration suite
npm run test:e2e     # Playwright browser smoke test (register -> upload -> review -> save)
npm run eval         # AI eval suite (extraction, RAG retrieval, abstention)
npm run build        # Production builds across all workspaces
```

---

## AI Evaluations (`npm run eval`)

To run offline against deterministic local fixtures + vector cosine search (uses local MongoDB `homevault_eval`):
```bash
npm run eval
```

To run live against Gemini (requires `LLM_API_KEY` in `.env`):
```bash
EVAL_LIVE=true npm run eval
```

### Recorded Eval Results (`evals/results/latest.json`)
> Recorded on `2026-12-01` in **Offline Mock Mode** (`mock` / `mock-heuristic` provider, local MongoDB vector cosine fallback, `RAG_MIN_SCORE=0.62`). Live Gemini numbers should be recorded separately by running `EVAL_LIVE=true npm run eval`.

| Suite | Dataset Size | Metric | Measured Result |
|---|---|---|---|
| **Extraction** (`mock-heuristic`) | 30 synthetic bills | Key Fields Accuracy (Brand, Model, Date, Warranty) | **100.0%** (Category: 36.7%) |
| **Extraction** | 30 synthetic bills | Average Latency | **1.3 ms** |
| **RAG Retrieval** (`mock`) | 30 QA pairs (3 manuals) | Hit@1 / Hit@5 / MRR | **90.0%** / **100.0%** / **0.944** |
| **RAG Grounding** (`mock`) | 30 QA pairs | Citation Correctness / Faithfulness | **83.3%** / **83.3%** |
| **Abstention** (`mock`) | 15 unanswerable + 3 control | True Abstention / False Abstention | **100.0%** (15/15) / **0.0%** (0/3) |

*Note on `RAG_MIN_SCORE` tuning:* Raising `RAG_MIN_SCORE` from `0.55` to `0.62` improved True Abstention from `73.3%` to `100.0%` (`maxUnanswerableScore = 0.606`, `minControlScore = 0.683`) while maintaining `0.0%` false abstention on control queries.

---

## Observability & Guardrails

- **LLM Telemetry Dashboard (`/admin/llm-usage`)**: Tracks calls by task, token totals, daily budget consumption, p50/p95 latencies, schema validation failure rates, and RAG abstain rates.
- **No Auto-Send Emails**: Agents can only invoke `create_service_draft`; emails with attached invoices are sent exclusively via user-confirmed `POST /api/drafts/:id/send`.
- **Tenant Isolation**: Every DB query and vector search strictly filters by session `userId`, returning `404` on foreign resource IDs.

## Known Limitations
- **Scanned PDFs**: Manuals without an embedded text layer require text-based PDFs (scanned image manuals are flagged cleanly for the user rather than silently producing broken chunks).
- **Local MongoDB vs Atlas**: Local MongoDB lacks `$vectorSearch` aggregation stages; `vector.service.ts` automatically falls back to exact scoped cosine ranking on filtered user/appliance chunks.
- **Offline Mock Mode**: Without `LLM_API_KEY`, extraction uses a deterministic sample/heuristic mock and chat uses fixture streaming responses.

---

## Demo Account & Showcase Walkthrough

Seed a full synthetic household account (8 appliances, 4 documents, 5 indexed manual chunks, 2 warranty alerts, and 1 service request draft):

```bash
npm run seed
```

Sign in at `/login` with:
- **Email:** `demo@homevault.app`
- **Password:** `Password123!`

See [docs/DEMO_GUIDE.md](./docs/DEMO_GUIDE.md) for the step-by-step 2-minute walkthrough script.

## Production Deployment

HomeVault includes a multi-stage `Dockerfile`, `docker-compose.yml`, and [DEPLOYMENT.md](./DEPLOYMENT.md) covering Atlas Vector Search setup, unified vs. split hosting, private S3 storage, and external cron triggers.
