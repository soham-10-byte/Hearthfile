# HomeVault — Implementation Plan

Build in vertical slices. Finish each phase's **Definition of Done (DoD)** before starting the next. Each phase has a ready-to-paste **agent prompt**. Time estimates assume part-time work with an AI coding agent: about 5 weeks total.

Always start an agent session with:
> Read `AGENTS.md`, `RULES.md`, and the docs listed in this phase. Propose a short plan, wait for my approval, then implement with tests.

---

## Phase 0 — Foundation (0.5 week)

**Docs:** ARCHITECTURE (sections 1, 2, 10), RULES.

**Tasks**
1. Monorepo with npm workspaces: `client` (Vite React TS), `server` (Express TS), `shared` (Zod).
2. Tooling: ESLint (with `no-restricted-imports` for provider SDKs outside `ai/gateway`), Prettier, `tsconfig` strict, Vitest, Husky pre-commit (lint-staged).
3. `server/src/config/env.ts` parses env with Zod and fails fast.
4. Express app skeleton: `helmet`, CORS, JSON body limit, `requestId` middleware, `pino` logger, central error middleware and `AppError`, `/api/health`.
5. Mongo connection, graceful shutdown.
6. Tailwind and shadcn/ui set up on the client with design tokens from `DESIGN.md`.
7. GitHub Actions CI: install, typecheck, lint, test, build.
8. `.env.example`, README skeleton.

**DoD:** `npm run dev` starts both apps; `/api/health` returns ok; CI green; app refuses to start with missing env.

**Agent prompt**
> Implement Phase 0 from `docs/IMPLEMENTATION_PLAN.md`. Set up the npm-workspaces monorepo, strict TypeScript, lint rules (including the restricted-imports rule for LLM SDKs), env validation with Zod, Express skeleton with the standard error envelope and request IDs, Mongo connection, Tailwind + shadcn on the client, and CI. Add tests for env parsing and the error middleware.

---

## Phase 1 — Auth and Appliances (1 week, part A)

**Docs:** PRD US-1, US-6 to US-9; ARCHITECTURE sections 4, 5, 7; DESIGN 5.1, 5.4.

**Tasks**
1. `User` model; register, login, logout, me; argon2id; JWT cookie; auth middleware; rate limits on auth routes.
2. `scoped(Model, userId)` helper and a test proving cross-user isolation.
3. `Appliance` model, CRUD routes with Zod validation, list filters (status, category, q, sort), pagination.
4. Warranty status helper (`unknown | active | expiring_soon | expired`) with unit tests incl. timezone edges.
5. Cascade delete service (stubbed for documents/chunks until later phases).
6. Client: auth pages, protected routes, dashboard with `ApplianceCard`, `WarrantyBadge`, filters, empty/loading states, manual create/edit form, appliance detail (Overview tab).
7. Seed script with 8 demo appliances.

**DoD:** user can register, log in, create/edit/delete appliances, see correct warranty badges; API tests include unauthenticated and cross-user (404) cases.

**Agent prompt**
> Implement Phase 1: auth (argon2id, httpOnly JWT cookie, rate limiting), the `scoped()` helper, Appliance CRUD with computed warranty status, and the dashboard and appliance detail UI exactly as in `DESIGN.md`. Include API tests for validation, unauthenticated access, and cross-user access returning 404. Add a seed script.

---

## Phase 2 — Upload and Storage (0.5 week)

**Docs:** PRD US-2; ARCHITECTURE sections 3.1, 5, 9; RULES C5.

**Tasks**
1. Storage adapter interface plus `LocalDiskStorage` (and `S3Storage` stub or implementation).
2. `Document` model and `POST /api/documents` using `multer` (memory or temp), MIME allow-list, magic-byte check (`file-type`), size limit, random keys.
3. `GET /api/documents/:id`, `GET /api/documents/:id/file` (authorised stream), `DELETE`.
4. Client `UploadDropzone` with progress and type selector; document list on the appliance Documents tab.
5. Processing placeholder: status `queued` and an in-process async runner interface (`enqueue(documentId)`), no AI yet.

**DoD:** files upload and download only for the owner; rejected types/sizes show clear messages; tests cover magic-byte spoofing (rename `.exe` to `.pdf`) and cross-user file access.

**Agent prompt**
> Implement Phase 2: storage adapter, secure upload endpoint with MIME allow-list and magic-byte verification, authorised file streaming, Document model, and the upload UI. No AI yet; add an `enqueue(documentId)` stub. Include tests for spoofed files and cross-user access.

---

## Phase 3 — LLM Gateway, Classification, Extraction (1 week, part A)

**Docs:** AI_SYSTEM_DESIGN sections 3, 4, 5, 11; PRD US-3; DESIGN 5.2, 5.3.

**Tasks**
1. Gateway interface, one real provider adapter (use the provider you have a key for), retry/backoff/timeout, budget check, `llm_logs` writes, pricing table.
2. Mock gateway for tests with fixture support.
3. Prompt loader and `prompts/classify.v1.md`, `prompts/extract.v1.md`, `prompts/repair.v1.md`.
4. `ExtractionSchema` in `shared/`. Pipelines: input prep (image downscale, PDF text or vision fallback), classify, extract, validate, repair loop (max 2), sanity checks, derived end date, review flags.
5. Wire into `enqueue`: `queued -> processing -> needs_review | failed`.
6. `POST /documents/:id/confirm`: validates edited fields, creates or attaches appliance, sets warranty. `POST /documents/:id/retry`.
7. Client: `ProcessingStatus`, polling, review screen with split preview and `ConfidenceField`, duplicate hint (P1).

**DoD:** upload a bill photo, see extracted fields with confidence flags, edit and save, appliance appears with correct warranty end date; failures fall back to a pre-filled manual form; `llm_logs` populated; tests use the mock gateway including a schema-failure then repair case.

**Agent prompt**
> Implement Phase 3 following `AI_SYSTEM_DESIGN.md` sections 3 to 5. Build the LLM gateway with one provider adapter plus a mock, the classify and extract pipelines with Zod validation and a max-2 repair loop, sanity checks, derived warranty end date, the confirm and retry endpoints, and the review UI per `DESIGN.md`. Do not persist an appliance before user confirmation. Add tests with the mock gateway.

---

## Phase 4 — Manual Ingestion and Vector Search (0.5–1 week)

**Docs:** AI_SYSTEM_DESIGN sections 6, 7.2; ARCHITECTURE `chunks`.

**Tasks**
1. `parsePdf` with per-page text, header/footer cleanup, scanned-page detection and clear failure.
2. `chunk` implementation with heading-aware splitting, 500–700 token targets, overlap, page and section metadata, context header; unit tests with fixture pages.
3. Embedding via gateway in batches; `Chunk` model; idempotent re-ingestion; status updates per step; sweeper for stuck jobs.
4. Create the Atlas Vector Search index (documented steps and a script or JSON in repo). `retrieve(userId, applianceId, query)` with mandatory pre-filter.
5. Client: manual upload bound to an appliance, status chip (Indexed/Processing/Failed + Retry).

**DoD:** a real manual PDF becomes searchable; a debug endpoint or script returns relevant chunks with scores; cross-tenant retrieval test returns nothing; deleting a document removes its chunks.

**Agent prompt**
> Implement Phase 4: manual parsing, heading-aware chunking with tests, batch embedding through the gateway, the `Chunk` model, the Atlas vector index definition and setup docs, and a `retrieve()` function that requires `userId` and `applianceId`. Add the ingestion status UI and a cross-tenant retrieval test. Make re-ingestion idempotent.

---

## Phase 5 — RAG Chat with Streaming (1 week, part B)

**Docs:** AI_SYSTEM_DESIGN 7; PRD US-10, US-11; DESIGN 5.5; RULES F4.

**Tasks**
1. `rewriteQuery` (history only), grounded answer prompt `rag_answer.v1.md`, citation mapping and validation, abstention logic.
2. `POST /api/chat/stream` SSE: save user message, stream tokens and citation events, save assistant message with usage; abort LLM call on client disconnect.
3. Conversations and messages endpoints.
4. Client: chat UI with streaming via fetch + ReadableStream, stop button, `CitationChip` popovers, suggested prompts, abstain styling, `AiDisclaimer`, no-manual state.
5. Rate limit and budget handling in the UI.

**DoD:** ask "what does error E4 mean?" on a real manual and get a cited streamed answer; asking something not in the manual abstains; history persists; tests cover citation stripping and abstention with the mock gateway.

**Agent prompt**
> Implement Phase 5: the RAG answer flow with query rewriting, similarity-threshold abstention, grounded prompt, citation mapping and validation, SSE streaming endpoint with cleanup on disconnect, conversation persistence, and the chat UI per `DESIGN.md`. Add tests for abstention and for removing invalid citations.

---

## Phase 6 — Agent Tools (0.5–1 week)

**Docs:** AI_SYSTEM_DESIGN 8; RULES E7, E8, E11.

**Tasks**
1. Tool interface, registry, Zod arg schemas, ownership checks, result truncation.
2. Implement tools: `search_manual`, `list_appliances`, `get_appliance_details`, `get_warranty_status`, `get_invoice_reference`, `set_reminder_preference`.
3. Agent loop with step cap, timeout, tool status SSE events, injection-safe wrapping of tool results.
4. Replace the Phase 5 chat handler with the agent (RAG becomes the `search_manual` tool plus direct grounded generation).
5. `prompts/agent_system.v1.md`.
6. Tests: unknown tool, bad args, foreign `applianceId`, step cap, a recorded multi-step conversation.

**DoD:** "which of my appliances are expiring soon?" is answered from real data via tools; manual questions still produce cited answers; tests for all rules in `RULES.md` H4 relating to agents pass.

**Agent prompt**
> Implement Phase 6: a tool registry and tool-calling loop per `AI_SYSTEM_DESIGN.md` section 8. `userId` must come from the session context, every ID argument must be ownership-checked, results truncated, steps capped. Integrate it into the chat stream with `tool_status` events. Write the listed tests, including a foreign-applianceId test.

---

## Phase 7 — Reminders and Service-Request Drafts (1 week, part C)

**Docs:** AI_SYSTEM_DESIGN 9, 10; ARCHITECTURE 3.4, 3.5, 8; PRD US-13, US-14; DESIGN 5.6, 5.7.

**Tasks**
1. `Reminder` model with unique index; `warrantyReminderScan` function (pure, date injected for testing); scheduler with `node-cron`; protected `/internal/run-reminders` for external schedulers.
2. Mailer (Nodemailer or Resend) with a template for reminder emails; optional one-line LLM tip with template fallback.
3. Notifications API and UI (bell, list, mark read, mute per appliance).
4. `Draft` model; `create_service_draft` tool; draft generation with fact verification against DB values; static brand-to-service-email map; editor UI; `POST /drafts/:id/send` with attachment of the invoice file and audit log.
5. Settings page: reminder offsets, timezone, export, delete account (cascade).

**DoD:** running the scan twice creates one reminder per (warranty, offset); emails render correctly; the draft flow works end to end and nothing sends without the Send click; tests prove the mailer is called only from the send endpoint.

**Agent prompt**
> Implement Phase 7: the idempotent reminder scan (unique index, injectable clock), cron scheduling, reminder emails, notifications UI, the service-request draft agent flow with fact verification, the draft editor and approval-based send endpoint, and the settings page including export and account deletion. Add tests for idempotency, the date edge cases, and that only the send endpoint calls the mailer.

---

## Phase 8 — Evals, Observability, Hardening (0.5–1 week)

**Docs:** AI_SYSTEM_DESIGN 13, 14; PRD section 7.

**Tasks**
1. Build the extraction golden set (30+ docs) and `labels.json`; runner prints a per-field accuracy table.
2. Build the RAG QA set (30+ questions over 2–3 public manuals), hit@k and MRR, faithfulness judge, citation correctness.
3. Abstention set (15+ questions); tune `RAG_MIN_SCORE`.
4. `/admin/llm-usage` (dev) dashboard: calls, latency, tokens, cost, validation-failure rate, abstain rate.
5. Security pass: dependency audit, rate limits verified, cookie flags, upload tests, CORS.
6. Playwright smoke test for the demo journey with a mocked gateway.

**DoD:** `npm run eval` produces real numbers; results table committed to README; CI passes; security checklist done.

**Agent prompt**
> Implement Phase 8: an eval harness in `evals/` with extraction, RAG, and abstention runners that output a results table and JSON, the LLM usage dev dashboard, and a Playwright smoke test. Do not fabricate any results; leave the README table to be filled from actual runs.

---

## Phase 9 — Polish, Deploy, Showcase (0.5 week)

**Tasks**
1. UX polish pass against `DESIGN.md` (states, copy, accessibility, mobile).
2. Deploy: Atlas, API host, web host, private storage bucket; set env vars; create the vector index in production; set up the cron or external scheduler.
3. Seed a demo account and demo documents (synthetic, no personal data).
4. README: architecture diagram, setup, eval table, limitations, future work.
5. Record a 2-minute demo video following the journey in `PROJECT.md` section 8.
6. Write your CV bullets with real numbers from evals.

**DoD:** public URL, demo account, README and video complete.

---

## Cross-cutting checklists

### Weekly rhythm
- Monday: pick the phase tasks, write or update tests first for risky parts.
- Midweek: run the app end to end; fix rough edges immediately.
- Friday: run `typecheck`, `lint`, `test`, and evals if AI changed; update docs; commit with a clear summary.

### Building the eval datasets without personal data
- **Bills:** create 20 to 30 synthetic invoices (HTML to PDF or image) with varied layouts, brands, date formats, and warranty phrasings; include 5 to 10 photographed or distorted variants (rotate, blur, low light).
- **Manuals:** use 2 to 3 publicly available appliance manuals (washing machine, AC, microwave). Write questions covering error codes, cleaning, specifications, installation, and safety, noting the gold page numbers.
- **Never** commit real personal documents.

### Interview talking points (prepare answers)
1. Why human review before saving extraction? (Trust, error cost.)
2. How do you prevent cross-user leaks in RAG and tools? (Server-side `userId`, pre-filter, ownership checks, tests.)
3. How does the assistant avoid hallucinating? (Grounding, citations, thresholds, abstention, evals.)
4. Why is the reminder not LLM-driven? (Determinism and reliability; LLM only for wording.)
5. How would you scale ingestion? (Queue and workers, hybrid retrieval, caching.)
6. How do you handle prompt injection from uploaded documents? (Untrusted labelling, no dangerous tools, validation, HITL.)
7. What did your evals show, and what did you change because of them?

### Risk register for the build
| Risk | Response |
|---|---|
| Free-tier LLM rate limits slow ingestion | Batch and back off; cache; smaller manuals for demo |
| Atlas vector index not ready right after creation | Wait for "READY" state; add startup check with clear error |
| Scanned manuals fail | Document the limitation; optional vision fallback later |
| Cron not running on sleeping free hosts | External scheduler hitting `/internal/run-reminders` with a secret |
| Scope creep | Anything not in PRD P0/P1 goes to a "Later" list |
