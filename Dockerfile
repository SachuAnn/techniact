# Stage 1: Install dependencies and build the React SPA
FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/
RUN npm ci

COPY shared ./shared
COPY client ./client
COPY server ./server

ARG VITE_SITE_URL=https://techniact.apps.example.com
ENV VITE_SITE_URL=${VITE_SITE_URL}
RUN npm run build && npm prune --omit=dev

# Stage 2: OpenShift-compatible production runtime (arbitrary non-root UID / GID 0)
FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8080 \
    HOME=/tmp

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/server ./server
COPY --from=builder /app/client/dist ./client/dist

# Grant root group (GID 0) permissions for OpenShift restricted-v2 SCC arbitrary UIDs
RUN chgrp -R 0 /app && chmod -R g=u /app

EXPOSE 8080
USER 1001

CMD ["npm", "start"]
