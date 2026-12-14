<div align="center">
  <img src="client/public/brand/mark.svg" alt="Hearthfile logo" width="84" height="84" />
  <h1>Hearthfile</h1>
  <p><strong>Every appliance, on file.</strong></p>
  <p>
    Keep your household receipts, warranties, manuals, and bills together — get reminded before cover ends, ask questions grounded in your manuals, and draft manufacturer service requests in seconds.
  </p>

  <p>
    <img src="https://img.shields.io/badge/TypeScript-5.5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/React-18-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 18" />
    <img src="https://img.shields.io/badge/Express-API-14483F?style=flat-square&logo=express&logoColor=white" alt="Express" />
    <img src="https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB" />
    <img src="https://img.shields.io/badge/AI-Gemini_%2B_Ollama-F2A81D?style=flat-square" alt="Gemini and Ollama" />
    <img src="https://img.shields.io/badge/Auth-Clerk_%2B_JWT-6C47FF?style=flat-square" alt="Clerk and JWT" />
    <img src="https://img.shields.io/badge/Vitest-97_passing-1D7342?style=flat-square" alt="97 tests passing" />
    <img src="https://img.shields.io/badge/Playwright-6_E2E_passing-1D7342?style=flat-square" alt="6 E2E passing" />
  </p>
</div>

---

## ✨ What Hearthfile Does

- **🛡️ Warranty & Coverage Tracking** — Visual coverage timeline bars (`Covered`, `Ends in X days`, `Ended`, `Unknown`) with automatic reminders before protection expires.
- **📄 Smart Bill & Manual Ingestion** — Upload PDFs or photos of invoices, warranty cards, and user manuals. AI extracts purchase/warranty fields for human review and indexes manuals into `768`-dim vector chunks.
- **💬 Ask Hearthfile (Home & Appliance RAG Assistant)** — Chat across **all appliances** on the home screen or drill into a specific appliance manual with live SSE streaming, page/section citations, safety notices, and honest abstention when a manual doesn't cover the answer.
- **✉️ Human-in-the-Loop Service Drafts** — AI prepares manufacturer service request drafts pre-filled with model, serial number, purchase date, invoice number, and warranty status. **You always review and send.**
- **🔔 Proactive Warranty Alerts** — Daily scheduled scans (`node-cron`) deliver idempotent in-app notifications and emails with category-specific maintenance tips.
- **🧠 Dual AI Provider Support** — Run **Google Gemini** in the cloud or **Ollama** (`llama3.2`) locally for free development, with automatic `MockGateway` fallback in tests.

---

## 🏗️ Architecture

```text
+-----------------------+       HTTP / SSE       +------------------------------------+
|     React Client      | <--------------------> |        Express API Server          |
| (Vite, TS, Tailwind,  |   (Clerk / httpOnly   |  (TS, Zod, Mongoose, Helmet,       |
|  Hearthfile Tokens)   |    hv_session cookie)  |   Rate Limit, Tenant Scoping)      |
+-----------------------+                        +------------------+-----------------+
                                                                    |
         +----------------------------------------------------------+------------------------------------+
         |                                                          |                                    |
         v                                                          v                                    v
+-----------------+                                      +----------------------+             +---------------------+
| Private File    |                                      |  MongoDB + Vector    |             |     LLM Gateway     |
| Storage         |                                      |  Search (Scoped)     |             |  (ai/gateway only)  |
| (Local / S3)    |                                      |  - Appliances        |             |  - Classify         |
+-----------------+                                      |  - Documents         |             |  - Extract + Repair |
                                                         |  - Chunks (768-dim)  |             |  - Embed            |
                                                         |  - Reminders/Drafts  |             |  - Agent Tools/RAG  |
                                                         |  - llm_logs          |             +----------+----------+
                                                         +----------------------+                        |
                                                                                   +---------------------+---------------------+
                                                                                   |                     |                     |
                                                                                   v                     v                     v
                                                                         +----------------+    +----------------+    +----------------+
                                                                         | GeminiGateway  |    | OllamaGateway  |    |  MockGateway   |
                                                                         | (Cloud / Prod) |    | (Local Free)   |    | (Tests / Dev)  |
                                                                         +----------------+    +----------------+    +----------------+
```

### Workspaces
| Folder | Purpose |
|---|---|
| `client/` | React 18 SPA (Vite, TypeScript, Tailwind CSS tokens, TanStack Query, React Router, Clerk React) |
| `server/` | Node.js + Express REST & SSE API (Mongoose, `node-cron`, Nodemailer, `pdf-parse`, `file-type`) |
| `shared/` | Shared Zod schemas and TypeScript DTOs (`@homevault/shared`) |
| `evals/` | Golden datasets and automated evaluation runners (`extraction`, `rag`, `abstention`) |
| `e2e/` | Playwright browser audit & end-to-end smoke suite |

---

## 🚀 Quickstart

### Prerequisites
- **Node.js 20+**
- **MongoDB 6+** running locally (`mongodb://localhost:27017`) or MongoDB Atlas
- *(Optional)* **Ollama** installed locally if you want free local inference (`ollama pull llama3.2`)

### Setup & Run
```bash
# 1. Install dependencies across all workspaces
npm install

# 2. Configure environment variables (never commit .env)
cp .env.example .env

# 3. Start both API server (port 4000) and Vite client (port 5173)
npm run dev
```

Open **http://localhost:5173/** in your browser.

---

## ⚙️ Environment Variables

| Variable | Default | Description |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/homevault` | MongoDB connection string |
| `JWT_SECRET` | *(required, >= 16 chars)* | HMAC signing secret for `hv_session` cookies |
| `COOKIE_SECURE` | `true` in prod, `false` in dev | Sets `Secure` flag on session cookies |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `STORAGE_DRIVER` | `local` | Private file storage backend (`local` or `s3`) |
| `LLM_PROVIDER` | `gemini` | Chat/extraction provider (`gemini`, `ollama`, `openai`, `anthropic`) |
| `LLM_API_KEY` | `""` | Provider API key (falls back to `MockGateway` when unset for Gemini) |
| `LLM_MODEL_CHAT` | `gemini-3.5-flash` | Model ID for RAG answers & agent orchestration |
| `LLM_MODEL_FAST` | `gemini-3.5-flash-lite` | Fast model ID for classification & query rewrite |
| `LLM_MODEL_EXTRACT` | `gemini-3.5-flash` | Multimodal model ID for structured bill extraction |
| `EMBEDDING_PROVIDER` | `gemini` | Embedding provider (`gemini` or `ollama`, independent from chat) |
| `EMBEDDING_MODEL` | `gemini-embedding-001` | Embedding model ID (`EMBEDDING_DIM=768`) |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama endpoint when `LLM_PROVIDER=ollama` |
| `RAG_TOP_K` | `6` | Maximum chunks retrieved per query |
| `RAG_MIN_SCORE` | `0.62` | Minimum similarity score threshold before abstaining |
| `AGENT_MAX_STEPS` | `5` | Hard cap on agent tool-calling steps per request |
| `USER_DAILY_TOKEN_BUDGET` | `200000` | Daily per-user token budget limit (`429 BUDGET_EXCEEDED`) |
| `MAX_UPLOAD_MB` | `15` | Maximum upload size in MB |
| `MAX_MANUAL_PAGES` | `300` | Maximum PDF pages accepted during manual ingestion |
| `REMINDER_CRON` | `"0 9 * * *"` | Cron schedule for warranty expiry notifications |
| `INTERNAL_CRON_SECRET` | `""` | Shared `x-cron-secret` header for `POST /api/internal/run-reminders` (fails closed when unset) |
| `SERVE_STATIC` | `false` | Set `true` to serve `client/dist` directly from Express |
| `CLERK_PUBLISHABLE_KEY` | `""` | Clerk Publishable Key for backend token verification (optional) |
| `CLERK_SECRET_KEY` | `""` | Clerk Secret Key for `@clerk/express` middleware (optional) |
| `VITE_CLERK_PUBLISHABLE_KEY` | `""` | Clerk Publishable Key exposed to React SPA (`<ClerkProvider>`) |

---

## 🧪 Verification & Scripts

```bash
npm run typecheck    # Strict TypeScript checks across shared, server, client
npm run lint         # ESLint including boundary rules outside ai/gateway
npm test             # Vitest unit, security, and API integration suite (19 files, 97 tests)
npm run test:e2e     # Playwright browser smoke & Hearthfile accessibility/layout audit (6 tests)
npm run eval         # AI eval suite (extraction, RAG retrieval, abstention)
npm run build        # Production builds across all workspaces
```

---

## 🔒 Security & Guardrails

- **Strict Tenant Isolation:** Every database query, file stream, reminder scan, telemetry query, and vector search scopes strictly to the authenticated `userId`, returning `404` on foreign resource IDs.
- **Verified Clerk & Session Hardening:** Enforces verified primary emails on Clerk linking, prevents `clerkId` overwrites (`409`), pins `HS256` JWTs with `tokenVersion` revocation on logout, and blocks form-encoded Login CSRF.
- **No Auto-Send Emails:** Agent tools can only create drafts (`create_service_draft`); emails are sent only after explicit user confirmation via `POST /api/drafts/:id/send`.
- **Atomic Token Quotas & Telemetry:** Per-user daily token rollover/increments prevent concurrent quota bypass, and `/admin/llm-usage` surfaces latency percentiles, cost, validation failure rates, and abstain rates.
- **Secret Hygiene:** `.env`, `.env.*`, `*.pem`, and `*.key` are ignored in both `.gitignore` and `.dockerignore` (only `.env.example` is tracked).

---

## 🚢 Production Deployment

Hearthfile ships with a multi-stage non-root [Dockerfile](./Dockerfile), hardened [docker-compose.yml](./docker-compose.yml), and [DEPLOYMENT.md](./DEPLOYMENT.md) covering MongoDB Atlas Vector Search, private S3 storage, Clerk production setup, and external cron triggers.
