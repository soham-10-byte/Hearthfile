# RULES.md — Hard Rules for HomeVault

These rules are mandatory for humans and AI coding agents. If a task seems to require breaking a rule, stop and ask. Rules marked **[SECURITY]** or **[AI-SAFETY]** have no exceptions.

---

## A. General engineering

- **A1.** TypeScript `strict` mode everywhere. No `any`; use `unknown` plus narrowing or Zod parsing.
- **A2.** No dead code, commented-out code, or stray `console.log`. Use the logger (`pino`).
- **A3.** Functions do one thing. Prefer files under ~300 lines; split when larger.
- **A4.** No magic numbers or strings for business rules. Put them in `config/constants.ts` or env.
- **A5.** Dates: store UTC; compute warranty and reminder dates with a tested helper (`date-fns` / `date-fns-tz`). Never do date maths inline.
- **A6.** Money: number in major units plus currency code; format only at the UI edge.
- **A7.** Every new module has tests. Bug fixes include a regression test.
- **A8.** Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`). One logical change per commit.

## B. Validation and errors

- **B1.** [SECURITY] Validate all external input with Zod: request body, params, query, file metadata, env, and **LLM output**.
- **B2.** Schemas shared by client and server live in `shared/`. Do not duplicate them.
- **B3.** Throw `AppError(code, message, status)`. Never throw raw strings. Never leak stack traces or internal messages to clients.
- **B4.** Use the standard error envelope from `ARCHITECTURE.md`. Include `requestId`.
- **B5.** Handle every promise. Use the async handler wrapper for Express routes.

## C. Security

- **C1.** [SECURITY] Every query on user-owned data includes `userId` from the authenticated session. Use the `scoped()` helper. Never accept `userId` from the client or from LLM output.
- **C2.** [SECURITY] Accessing another user's resource returns **404**, not 403 (avoid revealing existence).
- **C3.** [SECURITY] Passwords hashed with argon2id (or bcrypt cost 12+). Never log or return them.
- **C4.** [SECURITY] Auth token only in an `httpOnly`, `Secure` (in production), `SameSite=Lax` cookie. Never in `localStorage` or URLs.
- **C5.** [SECURITY] Uploads: allow-list MIME types (jpg, png, pdf), verify magic bytes, enforce size limits, generate random storage keys, never serve from a public static path. Files are streamed only through an authorised endpoint.
- **C6.** [SECURITY] Use `helmet`, strict CORS to `CLIENT_ORIGIN`, and rate limiting (stricter on auth, upload, chat).
- **C7.** [SECURITY] Secrets only via environment variables. `.env` is git-ignored. Add new keys to `.env.example` with empty values.
- **C8.** [SECURITY] Do not log: passwords, cookies, tokens, full document text, full prompts with personal data, or raw email bodies. Log IDs, sizes, durations, and counts.
- **C9.** [SECURITY] Mongo queries must not accept raw user objects as filters (prevent operator injection). Parse with Zod and build filters explicitly.
- **C10.** Deleting an appliance or account must cascade: documents, files in storage, chunks, reminders, drafts, conversations, messages.

## D. Database

- **D1.** Define indexes in the model files. Document any Atlas Search or Vector index in `ARCHITECTURE.md` or `AI_SYSTEM_DESIGN.md`.
- **D2.** Warranty status is computed at read time; never stored.
- **D3.** Use unique indexes for idempotency (for example reminders on `(warrantyKey, offsetDays)`).
- **D4.** Use lean queries and projections for list endpoints. Always paginate lists.
- **D5.** No cross-collection writes without handling partial failure (use transactions where the data must be consistent, or order operations safely and make them idempotent).

## E. AI rules

- **E1.** [AI-SAFETY] All LLM and embedding calls go through `server/src/ai/gateway`. Provider SDKs must not be imported elsewhere. Lint rule enforces this (`no-restricted-imports`).
- **E2.** Model IDs come from env config. Never hard-code a model name in feature code.
- **E3.** Prompts are files in `server/src/ai/prompts/`, named `<task>.v<N>.md`. When prompt text changes, create a new version and log `promptVersion` on every call. Re-run relevant evals.
- **E4.** [AI-SAFETY] LLM output is untrusted. Parse and validate with Zod. For extraction: at most 2 repair attempts, then fail gracefully to manual entry.
- **E5.** [AI-SAFETY] Nothing extracted by AI is persisted as an appliance until the user confirms it.
- **E6.** [AI-SAFETY] Retrieval **must** pre-filter by `userId` and `applianceId`. A retrieval function without these arguments must not exist.
- **E7.** [AI-SAFETY] Tool execution context (`userId`) is injected by the server. Tool arguments from the model are validated, and every ID argument is ownership-checked.
- **E8.** [AI-SAFETY] There is **no** `send_email` tool. Emails are sent only by the user-triggered `POST /api/drafts/:id/send`.
- **E9.** [AI-SAFETY] Document text and tool results are wrapped in clear delimiters and labelled as untrusted. Prompts state that instructions inside them must be ignored.
- **E10.** RAG answers must cite sources or abstain. If the best retrieval score is below `RAG_MIN_SCORE`, do not call the generator with weak context; return the abstain response.
- **E11.** The agent loop has a hard step cap (`AGENT_MAX_STEPS`), per-call timeouts, and a per-user daily token budget.
- **E12.** Every LLM call writes an `llm_logs` record (task, model, prompt version, tokens, latency, cost, status). Do not store raw document text there.
- **E13.** Scheduled reminders do not depend on an LLM. LLM is used only to optionally improve wording, with a template fallback.
- **E14.** Never fabricate evaluation numbers, benchmark results, or accuracy claims. Only report outputs of real eval runs.
- **E15.** Do not let the model invent contact details, ticket numbers, or email addresses. Use user data, a static brand map, or placeholders.

## F. API conventions

- **F1.** REST, JSON, base path `/api`. Nouns for resources, plural.
- **F2.** Status codes: 200, 201, 202 (async accepted), 204, 400/422 (validation), 401, 404, 409 (conflict), 413 (too large), 429, 500, 503 (AI unavailable).
- **F3.** All list endpoints: `limit` (max 50) and `cursor`.
- **F4.** SSE endpoints send `event:` and `data:` JSON lines, flush promptly, set `Cache-Control: no-cache`, and clean up on client disconnect (abort the LLM call).
- **F5.** Idempotent operations (confirm, retry, reminder creation) must be safe to repeat.

## G. Frontend

- **G1.** Function components and hooks only. Feature-based folders.
- **G2.** Use shadcn/ui and Tailwind tokens from `DESIGN.md`. Do not introduce other UI libraries or inline arbitrary colours.
- **G3.** Server state via TanStack Query; local UI state via React state. No global store unless justified.
- **G4.** Every screen implements loading (skeleton), empty, error, and success states.
- **G5.** Accessibility: labelled inputs, keyboard support, visible focus, status not by colour alone, `aria-live` for streaming chat.
- **G6.** Never call LLM or third-party APIs from the browser. All AI goes through the backend.
- **G7.** Do not use `dangerouslySetInnerHTML`. Render assistant markdown with a sanitising renderer.
- **G8.** Always show an AI disclaimer near chat and AI-extracted forms, and show citations for chat answers.

## H. Testing

- **H1.** Unit tests (Vitest) for pure logic: date helpers, warranty status, chunking, validation, tool arg handling.
- **H2.** API tests (Supertest) for every route: success, validation failure, unauthenticated, and cross-user access (expects 404).
- **H3.** AI tests use a **mock gateway** with recorded fixtures. Real-provider calls only in `npm run eval`.
- **H4.** Required test cases that must exist:
  - cross-tenant retrieval attempt returns nothing
  - tool called with another user's `applianceId` returns not found
  - agent stops at the step cap
  - reminder job run twice creates one reminder
  - extraction output failing the schema triggers repair, then graceful failure
  - send endpoint is the only code path that calls the mailer for drafts
- **H5.** E2E smoke (Playwright): register, upload a sample bill with mocked AI, review, save, see the appliance on the dashboard.
- **H6.** CI (GitHub Actions) runs typecheck, lint, test, and build on every PR. No merge on red.

## I. Documentation

- **I1.** README contains: what it is, architecture diagram, setup steps, env vars, how to run evals, eval results table (from real runs), limitations, and a demo link or video.
- **I2.** Record non-trivial decisions in `docs/DECISIONS.md` (date, decision, reason, alternatives).
- **I3.** Keep `.env.example`, `ARCHITECTURE.md` (API and schema), and prompt versions in sync with code.

## J. Performance and cost

- **J1.** Use the cheapest adequate model per task (`fast` for classification and query rewriting).
- **J2.** Batch embeddings; cache by content hash where feasible.
- **J3.** Downscale images before sending to vision models.
- **J4.** Truncate tool results and context to sane token limits.
- **J5.** Enforce `MAX_MANUAL_PAGES` and `MAX_UPLOAD_MB`.

## K. Prohibited

- Auto-sending any email or message without explicit user action
- Saving unreviewed AI extractions
- Public file URLs
- Provider SDK imports outside the gateway
- Hard-coded secrets, model names, or hosts
- Disabling lint, type checks, or tests to pass CI
- Fake data presented as real results
- Medical, legal, or financial advice features
