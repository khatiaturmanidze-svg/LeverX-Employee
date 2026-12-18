FROM node:22-bookworm AS dependencies
WORKDIR /app

# The shared TypeScript config uses vite/client from the frontend workspace.
COPY package.json package-lock.json ./
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/backend/package.json ./apps/backend/
RUN --mount=type=cache,target=/root/.npm HUSKY=0 npm ci --include=dev --no-audit --no-fund

COPY apps/backend/prisma.config.ts ./apps/backend/
COPY apps/backend/prisma ./apps/backend/prisma

FROM dependencies AS migrate
WORKDIR /app/apps/backend
USER node
CMD ["npm", "run", "db:migrate"]

FROM dependencies AS build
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
