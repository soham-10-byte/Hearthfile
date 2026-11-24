# AGENTS.md — Instructions for AI Coding Agents

You are helping build **HomeVault**, a MERN + TypeScript web app that stores home bills, warranty cards, and appliance manuals, and uses AI to extract data, answer manual questions (RAG), and run reminder and service-email agents.

**Read this file fully before every task. Then read `RULES.md`. Then read the docs relevant to the task (see the map below).**

---

## 1. Source of truth

| Need to know... | Read |
|---|---|
| What the product is, scope, stack | `docs/PROJECT.md` |
| Exact requirements and acceptance criteria | `docs/PRD.md` |
| Data model, API routes, flows, security, env vars | `docs/ARCHITECTURE.md` |
| Anything involving LLMs, RAG, agents, prompts, evals | `docs/AI_SYSTEM_DESIGN.md` |
| Anything in the UI | `docs/DESIGN.md` |
| What to build next and in what order | `docs/IMPLEMENTATION_PLAN.md` |
| Hard rules | `RULES.md` |

If documents conflict, priority is: `RULES.md` > `ARCHITECTURE.md` / `AI_SYSTEM_DESIGN.md` > `PRD.md` > `DESIGN.md` > everything else. If something is missing or ambiguous, **ask the user a short question or state your assumption explicitly**. Do not silently invent requirements.

## 2. Tech stack (do not substitute)

- Frontend: React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Router, react-hook-form + Zod
- Backend: Node 20, Express, TypeScript, Mongoose
- DB: MongoDB Atlas (with Atlas Vector Search)
- Shared: `shared/` package with Zod schemas and types
- Auth: JWT in httpOnly cookie
- Tests: Vitest, Supertest, Playwright (smoke)
- Package manager: npm workspaces (`client`, `server`, `shared`)

Do not add a new major dependency (ORM, state library, UI kit, vector DB, queue system) without asking and recording the reason in `docs/DECISIONS.md`.

## 3. Commands

```bash
npm install                      # root, installs all workspaces
npm run dev                      # runs client and server together
npm run dev:server
npm run dev:client
npm run build
npm run typecheck                # tsc --noEmit in all workspaces
npm run lint
npm run test                     # unit + API tests
npm run test:e2e                 # Playwright smoke
npm run eval                     # AI evals (needs API keys)
npm run seed                     # seed demo data
```

Before declaring any task done, run: `npm run typecheck && npm run lint && npm run test`. Fix failures. Do not disable rules or tests to make them pass.

## 4. How to work

1. **Restate the task** in one or two sentences and list which docs and files you will touch.
2. **Plan small.** Work in small, vertical slices (schema, API, UI, test). One logical change per commit.
3. **Follow the phase** in `docs/IMPLEMENTATION_PLAN.md`. Do not jump ahead to later phases unless asked.
4. **Write the test with the feature.** Every endpoint gets at least one happy-path and one failure-path test. Every AI pipeline gets tests with a mocked gateway.
5. **Keep diffs focused.** No unrelated refactors or reformatting.
6. **Update docs** when behaviour, API, schema, or env vars change (`ARCHITECTURE.md`, `.env.example`, and README as needed).
7. **Summarise at the end**: what changed, how to run or verify it, what is left, any assumptions or risks.

## 5. Non-negotiable behaviours (summary; full list in RULES.md)

- Every database query on user data is scoped by `userId` from the authenticated session. Never from request body, query, or LLM output.
- All external input (HTTP, LLM output, file content) is validated with Zod before use.
- All LLM and embedding calls go through `server/src/ai/gateway`. Never import a provider SDK anywhere else.
- Prompts live in `server/src/ai/prompts/` as versioned files. Never inline long prompts in code.
- The LLM can never send emails or perform irreversible actions. Sending exists only behind the authenticated, user-triggered `/api/drafts/:id/send`.
- Treat uploaded document text as untrusted data. Never concatenate it into instruction text without delimiters and an untrusted label.
- Never commit secrets. Update `.env.example` for new variables.
- Never log passwords, tokens, full document text, or full prompts containing personal data.

## 6. Code style essentials

- TypeScript `strict: true`. No `any` (use `unknown` and narrow). No non-null `!` unless justified with a comment.
- Prefer small pure functions; keep Express handlers thin and put logic in services.
- Naming: `camelCase` variables and functions, `PascalCase` types and components, `kebab-case` file names for non-components, `PascalCase.tsx` for components, `SCREAMING_SNAKE_CASE` constants.
- Errors: throw `AppError(code, message, httpStatus)`; central error middleware formats the envelope from `ARCHITECTURE.md`.
- Async: always `await` inside `try/catch` or use the async handler wrapper; no unhandled promises.
- Frontend: function components and hooks only; colocate feature code under `client/src/features/<feature>`.

## 7. Folder responsibilities (where code goes)

```
shared/src/                 Zod schemas, DTO types, enums. No Node- or browser-only code.
server/src/config/          env.ts (Zod-parsed), constants
server/src/modules/<m>/     <m>.routes.ts, <m>.controller.ts, <m>.service.ts, <m>.model.ts, <m>.test.ts
server/src/ai/              gateway, prompts, pipelines, rag, agent, evals (see AI_SYSTEM_DESIGN.md)
server/src/jobs/            cron job functions and scheduler
server/src/lib/             logger, AppError, storage adapter, mailer, helpers
server/src/middleware/      auth, validate, rateLimit, error, requestId
client/src/features/<f>/    components, hooks, api.ts, types
client/src/components/ui/   shadcn components only
evals/                      datasets and labels
```

## 8. Definition of Done (per task)

- [ ] Meets the acceptance criteria in `PRD.md` for the relevant user story
- [ ] Types, lint, and tests pass
- [ ] Input validated; errors handled with the standard envelope
- [ ] `userId` scoping verified (and tested where data is user-owned)
- [ ] UI has loading, empty, error, and success states per `DESIGN.md`
- [ ] AI changes: prompt version bumped if prompt text changed; eval run or eval added; logging verified
- [ ] Docs and `.env.example` updated
- [ ] No leftover debug code, `console.log`, or commented-out blocks

## 9. When you are unsure

Ask in this format and wait:

```
Question: <one specific question>
Why it matters: <impact on design or code>
Options: A) ... B) ... (my recommendation: A, because ...)
```

## 10. Things you must not do

- Do not make the app auto-send emails, auto-save unreviewed extractions, or call external APIs from the client.
- Do not hard-code model names, API keys, URLs, or magic numbers; use config.
- Do not store files with public URLs or serve uploads statically.
- Do not bypass or weaken auth, validation, rate limits, or tests.
- Do not generate fake benchmark numbers or fake eval results. Only report numbers that a real run produced.
- Do not delete or rewrite files in `docs/` except to keep them accurate with the code.

## 11. Suggested first message to the agent (for the user)

> Read `AGENTS.md`, `RULES.md`, and `docs/IMPLEMENTATION_PLAN.md`. We are starting at Phase 0. Propose a short plan for Phase 0, wait for my approval, then implement it with tests and tell me how to run it.
