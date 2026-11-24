# HomeVault — Product Requirements Document (PRD)

Version 1.0 · Status: Approved for MVP build

---

## 1. Summary

HomeVault is a web app where a household stores purchase bills, warranty cards, and appliance manuals. AI extracts the key facts, answers questions from the manuals, warns before warranties expire, and drafts service-request emails.

## 2. Goals and non-goals

### Goals
- G1. Make it possible to find any appliance's purchase proof and warranty status in under 10 seconds.
- G2. Remove manual data entry: at least 80% of fields extracted correctly on typical Indian bills.
- G3. Answer manual questions with page citations, and say "I don't know" rather than guess.
- G4. Ensure the user never loses a warranty claim due to forgetting a date.
- G5. Keep the system small enough for one developer to build and explain in two minutes.

### Non-goals
- Automatic claim filing, automatic email sending, price tracking, product recommendations, native apps, multi-language UI (English first).

## 3. Personas

**Priya, 34, household manager (primary).** Buys appliances online and offline. Receives invoices on email and WhatsApp. Frustrated by hunting for bills when service is needed. Not technical.

**Rahul, 24, renter (secondary).** Moves cities every 1–2 years. Wants proof of purchase for his laptop, phone, and mixer-grinder to be portable and searchable.

## 4. User stories and acceptance criteria

Priority: **P0** = MVP must-have, **P1** = should have, **P2** = later.

### Authentication
- **US-1 (P0)** As a user I can register and log in with email and password.
  - AC: Password minimum 8 chars; duplicate email returns a clear error; session persists via httpOnly cookie; logout clears it.

### Upload and extraction
- **US-2 (P0)** As a user I can upload a JPG/PNG/PDF (max 15 MB) of a bill, warranty card, or manual.
  - AC: Unsupported types and oversize files are rejected with a clear message; upload shows progress; the file is stored privately and only accessible to its owner.
- **US-3 (P0)** As a user, after uploading a bill or warranty card, I see extracted fields for review.
  - AC: Fields shown: product name, brand, model, serial number, category, purchase date, seller, amount, warranty duration, warranty end date. Each field has a confidence indicator. Low-confidence or missing fields are highlighted. I can edit any field. Nothing is saved to my appliances until I confirm.
- **US-4 (P0)** As a user I can attach a manual to an appliance.
  - AC: Manual processing shows status (Queued, Parsing, Indexing, Ready, Failed). On failure I see a reason and a Retry button.
- **US-5 (P1)** As a user, if I upload a bill for an appliance that likely already exists (same brand and model, or serial), the app asks whether to attach it instead of creating a duplicate.

### Appliances and warranties
- **US-6 (P0)** As a user I see a dashboard listing appliances with a warranty status badge: Active, Expiring soon (30 days or fewer), Expired, Unknown.
  - AC: Sorted by soonest expiry by default; filter by status and category; search by name or brand.
- **US-7 (P0)** As a user I can open an appliance and see all its details, its documents, and download or view the original files.
- **US-8 (P1)** I can manually create or edit an appliance without uploading anything.
- **US-9 (P0)** I can delete an appliance. AC: all its documents, chunks, reminders, and chats are deleted too; confirmation required.

### Chat with manual (RAG)
- **US-10 (P0)** As a user I can ask a question about an appliance and get a streamed answer grounded in its manual.
  - AC: Answers cite page numbers; clicking a citation shows the source passage; if the manual lacks the answer, the assistant says so and does not invent one; if no manual is uploaded, it says so and offers an upload.
- **US-11 (P1)** Conversation history is saved per appliance.
- **US-12 (P2)** Global chat across all appliances.

### Agentic features
- **US-13 (P0)** As a user I receive reminders at 30, 7, and 1 day before a warranty ends.
  - AC: in-app notification and email; each reminder is sent once only (idempotent); I can mute reminders per appliance.
- **US-14 (P0)** As a user I can ask the assistant to draft a service-request email, or accept the offer inside a reminder.
  - AC: the draft includes appliance name, brand, model, serial number, purchase date, invoice number, warranty status, and my described issue; I can edit it; sending requires my explicit click; the draft links the invoice file as an attachment; the app never sends without approval.
- **US-15 (P1)** The assistant can answer "which of my appliances are expiring soon?" using the user's own data (tool calling, not guessing).

### Trust, privacy, control
- **US-16 (P0)** I can export all my data (JSON plus files) and delete my account and all data.
- **US-17 (P0)** The app tells me clearly that AI can make mistakes and shows the source for answers.

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-1 | The system SHALL classify each upload as `invoice`, `warranty_card`, `manual`, or `other`. |
| FR-2 | The system SHALL extract structured fields using an LLM with a JSON schema, validate against a Zod schema, and retry with a repair prompt up to 2 times on failure. |
| FR-3 | The system SHALL NOT persist extracted data as an appliance until the user confirms. |
| FR-4 | The system SHALL compute warranty end date from purchase date plus duration when the end date is not printed, and mark it `derived`. |
| FR-5 | The system SHALL chunk manuals, embed chunks, and store them with `userId`, `applianceId`, `documentId`, and page number. |
| FR-6 | Retrieval SHALL always pre-filter by `userId` and `applianceId`. |
| FR-7 | The RAG answer SHALL include citations that map to retrieved chunks, and the system SHALL abstain when the top retrieval score is below a configured threshold. |
| FR-8 | The agent SHALL only call whitelisted tools; `userId` SHALL be injected server-side and never taken from LLM output. |
| FR-9 | The agent loop SHALL be limited to a configurable maximum number of steps (default 5). |
| FR-10 | Any action with an external side effect (send email) SHALL require explicit user approval. |
| FR-11 | Reminder jobs SHALL be idempotent: one reminder per (warranty, offset) pair. |
| FR-12 | Every LLM call SHALL be logged with model, prompt version, token counts, latency, estimated cost, and outcome. |
| FR-13 | Uploaded documents SHALL be treated as untrusted data and never as instructions to the LLM. |

## 6. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 Performance | Extraction result in under 15 s for a single-page image; first streamed token of chat answer in under 3 s (p50). |
| NFR-2 Reliability | Failed ingestion is retryable; no half-saved appliance state. |
| NFR-3 Security | OWASP basics: hashed passwords, httpOnly cookies, rate limiting, input validation, per-user data isolation, private file access via signed or authorised URLs only. |
| NFR-4 Privacy | Data used only to serve the user; no training on user data by the app; users can export and delete. Provider data-handling noted in README. |
| NFR-5 Cost | Hard per-user daily LLM budget (configurable) with a friendly message when reached. |
| NFR-6 Accessibility | WCAG 2.1 AA targets: keyboard navigation, contrast, labelled inputs. |
| NFR-7 Maintainability | Strict TypeScript, shared schemas, modular structure, tests on critical paths. |
| NFR-8 Observability | Structured logs with request IDs; LLM call logs queryable. |

## 7. Success metrics

Product metrics are measured on your own test set during development (there are no real users at first):

| Metric | Target |
|---|---|
| Extraction field accuracy (golden set of at least 30 docs) | 85% or higher on key fields (brand, model, purchase date, warranty duration) |
| Retrieval hit@5 on manual QA set (at least 30 questions) | 85% or higher |
| Answer faithfulness (judged on QA set) | 90% or higher with correct citations |
| Abstention correctness (questions not in manual) | 90% or higher correctly refuse |
| Reminder idempotency | 0 duplicate reminders in tests |
| Median end-to-end extraction time | Under 15 s |

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| LLM misreads numbers or dates | Zod validation, date sanity checks (not in future, not before 1990), confidence flags, mandatory human review |
| Hallucinated manual answers | Grounded prompt, citations, similarity threshold, abstain behaviour, eval set |
| Prompt injection inside uploaded docs | Treat text as data, delimiters, instruction hierarchy, no tools exposed to the extraction and RAG-answer steps, output validation |
| Scanned manuals with poor text | Vision-LLM fallback per page, or OCR (Tesseract) fallback; show quality warning |
| Cost blow-up | Per-user budget, caching of embeddings, small models for classification, page limits (e.g. 300 pages) |
| Data leak across users | Server-side `userId` scoping in every query, vector pre-filter, tests that attempt cross-tenant access |
| Free-tier limits (Atlas M0, LLM quotas) | Provider abstraction, graceful degradation, queue and retry |

## 9. Release plan

| Milestone | Contents |
|---|---|
| M1 (week 1) | Auth, appliance CRUD, upload and storage |
| M2 (week 2) | Classification, extraction, review UI |
| M3 (week 3) | Manual ingestion, vector search, streaming chat with citations |
| M4 (week 4) | Reminders, tool-calling agent, service email drafts |
| M5 (week 5) | Evals, logging dashboard, polish, deploy, README, demo video |

## 10. Open questions (decide early, record the answer here)

1. Which LLM provider and models for chat, extraction, and embeddings? (Set in `.env`; the design does not depend on the choice.)
2. File storage for production: S3 or Cloudflare R2?
3. Email provider: SMTP (Gmail app password) or Resend?
4. Are scanned manuals in scope for MVP or only text PDFs? (Recommended: text PDFs first, scans as a stretch.)
