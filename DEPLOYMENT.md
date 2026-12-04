# HomeVault — Production Deployment Guide

This guide covers deploying HomeVault (API + React SPA + MongoDB Atlas Vector Search + Storage + Scheduler).

---

## 1. MongoDB Atlas & Vector Search Setup

1. Create a MongoDB Atlas cluster (M0 free tier works cleanly).
2. Create the database user and allow network access from your API host.
3. Run the Atlas Vector Search index provisioning script or create the index manually in Atlas UI:
   ```bash
   # Ensure MONGODB_URI is set in your environment
   npx tsx server/src/scripts/create_vector_index.ts
   ```
   Or paste the index definition on collection `chunks` named `chunks_vector`:
   ```json
   {
     "fields": [
       { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
       { "type": "filter", "path": "userId" },
       { "type": "filter", "path": "applianceId" }
     ]
   }
   ```

---

## 2. Deployment Options

### Option A: Unified Container (Docker / Render / Fly.io / Railway)
HomeVault ships with a multi-stage `Dockerfile` and `docker-compose.yml` that compile `@homevault/shared`, `@homevault/server`, and `@homevault/client`, serving the React SPA directly from Express (`SERVE_STATIC=true`).

```bash
# Local full-stack production test via Docker Compose
docker compose up --build
```

Set these environment variables in your host dashboard:
- `NODE_ENV=production`
- `SERVE_STATIC=true`
- `MONGODB_URI=mongodb+srv://...`
- `JWT_SECRET=<random-64-char-hex-string>`
- `COOKIE_SECURE=true` (when served over HTTPS)
- `CLIENT_ORIGIN=https://your-app-domain.com`
- `LLM_API_KEY=<your-gemini-api-key>`
- `INTERNAL_CRON_SECRET=<random-secret-for-external-scheduler>`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`

### Option B: Split Hosting (Vercel Web + Render/Railway API)
1. Deploy `client/` to Vercel (`npm run build --workspace=client`, output `client/dist`). Set Vite proxy or API rewrite `/api/*` -> `https://your-api-host.com/api/*`.
2. Deploy root workspace (`server/` + `shared/`) to Render/Railway (`npm run build --workspace=@homevault/shared && npm run build --workspace=@homevault/server`, start command `node server/dist/server.js`).
3. Set `CLIENT_ORIGIN=https://your-vercel-app.vercel.app`, `COOKIE_SECURE=true`, and `SERVE_STATIC=false`.

---

## 3. Storage Configuration
- For ephemeral container hosts (Render free tier), set `STORAGE_DRIVER=s3` with S3/Cloudflare R2 credentials (`S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) so uploaded invoices and manuals persist across deploys and remain private behind `/api/documents/:id/file`.

---

## 4. Scheduled Reminders on Sleeping Hosts
If your host puts idle web containers to sleep, `node-cron` will not fire overnight. Trigger the scanner externally once per day via cron-job.org or GitHub Actions:

```bash
curl -X POST https://your-app-domain.com/api/internal/run-reminders \
  -H "x-cron-secret: $INTERNAL_CRON_SECRET"
```

---

## 5. Seed Synthetic Showcase Data
To populate a demo account (`demo@homevault.app` / `Password123!`) with 8 synthetic appliances, invoices, indexed manual chunks, notifications, and a service draft:

```bash
npm run seed
```
