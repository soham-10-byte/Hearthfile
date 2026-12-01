# HomeVault — Architecture & Engineering Decisions

This log records key technical decisions made across Phases 0–8 in accordance with `RULES.md` (Rule I2).

---

## 2026-11-24 — Isolated LLM Gateway Abstraction (`ai/gateway`)
- **Decision:** Route all LLM and embedding calls exclusively through `server/src/ai/gateway`, enforced via ESLint `no-restricted-imports`.
- **Reason:** Prevents vendor lock-in, guarantees centralized retry/backoff, uniform cost/latency logging (`llm_logs`), daily token budget enforcement, and deterministic `MockGateway` testing in CI.
- **Alternatives Considered:** Calling `@google/genai` directly inside route handlers or services (rejected due to testability and safety compliance risks).

## 2026-11-24 — Server-Side `userId` Scoping (`scoped()` Helper)
- **Decision:** Wrap all Mongoose queries on tenant-owned collections using `scoped(Model, userId)` returning 404 on foreign resource IDs.
- **Reason:** Prevents broken object-level authorization (BOLA/IDOR) and avoids revealing whether another user's resource ID exists.
- **Alternatives Considered:** Relying on route-level checks or passing `userId` as tool parameters from LLM output (rejected per Rules C1, C2, E7).

## 2026-11-25 — Human Confirmation Before Persisting Extracted Appliances
- **Decision:** Store AI-extracted invoice/warranty data temporarily on the `Document` record (`status: "needs_review"`) and persist an `Appliance` only upon explicit `POST /api/documents/:id/confirm`.
- **Reason:** OCR/vision extraction can misread dates or model numbers. Human review protects data integrity and allows attaching to existing appliances to avoid duplicates.
- **Alternatives Considered:** Auto-creating `Appliance` documents immediately after upload (rejected per Rule E5).

## 2026-11-26 — Scoped Vector Search with Local Exact Cosine Fallback
- **Decision:** Pre-filter Atlas `$vectorSearch` strictly by `{ userId, applianceId }`, and automatically fall back to a scoped in-memory cosine similarity ranker when `$vectorSearch` is unavailable (local MongoDB / CI).
- **Reason:** Ensures local development and Vitest integration suites exercise real scoped vector retrieval without needing an Atlas cluster in CI.
- **Alternatives Considered:** Mocking the entire retrieval service in tests (rejected because it bypasses real embedding similarity and filtering behavior).

## 2026-11-30 — Deterministic Reminder Scanner + Human-Gated Service Drafts
- **Decision:** Trigger warranty reminders via a deterministic cron scanner (`node-cron`) backed by a unique `(userId, applianceId, warrantyEndDate, offsetDays)` index. Keep `send_email` completely absent from agent tools; dispatch only from `POST /api/drafts/:id/send`.
- **Reason:** Schedules must never depend on probabilistic LLM behavior, and outbound emails with invoice attachments require explicit human confirmation (Rules E8, E13).
- **Alternatives Considered:** Exposing a `send_email` tool to the agent loop (rejected per Rule E8).

## 2026-12-01 — Tuning `RAG_MIN_SCORE` via Abstention Evaluation
- **Decision:** Raised default `RAG_MIN_SCORE` from `0.55` to `0.62` based on Phase 8 abstention eval scores (`maxUnanswerableScore = 0.606`, `minControlScore = 0.683`).
- **Reason:** Increased unanswerable refusal accuracy from `73.3%` to `100.0%` while maintaining `0%` false abstention on in-scope control queries.
- **Alternatives Considered:** Keeping `0.55` (rejected due to false matches on brand/category keywords in out-of-scope queries).
