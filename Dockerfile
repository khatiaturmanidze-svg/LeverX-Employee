FROM node:22-bookworm AS dependencies
WORKDIR /app

# The shared TypeScript config uses vite/client from the frontend workspace.
COPY package.json package-lock.json ./
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/backend/package.json ./apps/backend/
RUN --mount=type=cache,target=/root/.npm HUSKY=0 npm ci --include=dev --no-audit --no-fund

FROM dependencies AS frontend
COPY tsconfig.common.json ./
WORKDIR /app/apps/frontend
# Vite writes its dependency cache and temporary config under node_modules.
RUN mkdir -p node_modules && chown node:node node_modules
COPY apps/frontend/index.html apps/frontend/tsconfig.json apps/frontend/vite.config.js ./
COPY apps/frontend/vitest.config.ts apps/frontend/setUpTests.ts ./
COPY apps/frontend/src ./src
COPY apps/frontend/public ./public
USER node
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM dependencies AS prisma
COPY apps/backend/prisma.config.ts ./apps/backend/
COPY apps/backend/prisma ./apps/backend/prisma

FROM prisma AS migrate
WORKDIR /app/apps/backend
USER node
CMD ["npm", "run", "db:migrate"]

FROM prisma AS build
COPY tsconfig.common.json ./
COPY apps/backend/tsconfig.json ./apps/backend/
COPY apps/backend/src ./apps/backend/src
RUN npm run build --workspace=@mono/backend && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim AS backend
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
WORKDIR /app/apps/backend
COPY apps/backend/package.json apps/backend/openapi.yaml ./
COPY --from=build /app/apps/backend/dist ./dist

USER node
ENV PORT=3000
EXPOSE 3000
CMD ["node", "dist/server.js"]
