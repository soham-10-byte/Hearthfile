# HomeVault

HomeVault is a privacy-first web application where households store purchase bills, warranty cards, and appliance manuals. AI extracts key facts, answers questions strictly grounded in user manuals (with page citations and abstention), proactively warns before warranties expire, and drafts human-in-the-loop service-request emails.

## Architecture

Modular monolith with clean boundary layers:
- `client`: React SPA (Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query)
- `server`: Node.js + Express API (TypeScript, Mongoose)
- `shared`: Shared Zod schemas and TypeScript types
- `storage`: Pluggable local disk / S3-compatible private storage adapter
- `database`: MongoDB Atlas with Vector Search
- `ai/gateway`: Isolated LLM gateway abstraction adhering to strict safety rules

## Quickstart

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env

# 3. Run development servers (API on 4000, Web on 5173)
npm run dev
```

## Available Scripts

- `npm run dev`: Run server and client concurrently
- `npm run dev:server`: Run Express backend
- `npm run dev:client`: Run Vite frontend
- `npm run build`: Build all workspaces
- `npm run typecheck`: Run TypeScript compiler checks across all workspaces
- `npm run lint`: Run ESLint checks
- `npm run test`: Run unit and API tests with Vitest
- `npm run test:e2e`: Run Playwright end-to-end smoke tests
- `npm run eval`: Run LLM evals against golden test sets
