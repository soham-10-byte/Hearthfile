# Stage 1: Install & build all workspaces
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci

COPY shared ./shared
COPY server ./server
COPY client ./client

ARG VITE_CLERK_PUBLISHABLE_KEY=""
ENV VITE_CLERK_PUBLISHABLE_KEY=${VITE_CLERK_PUBLISHABLE_KEY}

RUN npm run build

# Stage 2: Production runtime
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV SERVE_STATIC=true
ENV PORT=4000

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/

RUN npm ci --omit=dev --workspace=@homevault/shared --workspace=@homevault/server

COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/src/ai/prompts ./server/dist/ai/prompts
COPY --from=builder /app/client/dist ./client/dist

RUN mkdir -p /app/.data/uploads && chown -R node:node /app

USER node

EXPOSE 4000

CMD ["node", "server/dist/server.js"]
