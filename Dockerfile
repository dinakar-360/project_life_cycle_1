# Cycle 360: one image that serves the API and the built web app.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --ignore-scripts=false
COPY . .
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run db:generate -w @cycle360/server \
 && npm run build -w @cycle360/web \
 && npm run build -w @cycle360/server

FROM node:24-bookworm-slim
ENV NODE_ENV=production PORT=3000 WEB_DIST=/app/web NAS_ROOT=/nas
# Preview tools: ffmpeg/ffprobe for video, poppler (pdftoppm/pdfinfo) for PDF and AI. Images use sharp.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg poppler-utils \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app/apps/server
COPY package.json package-lock.json /app/
COPY packages/shared/package.json /app/packages/shared/
COPY apps/server/package.json ./
COPY apps/web/package.json /app/apps/web/
# Runtime dependencies only (the Prisma CLI is one of them: migrations run at start).
RUN cd /app && npm ci --omit=dev -w @cycle360/server --include-workspace-root=false && npm cache clean --force
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /app/apps/server/prisma ./prisma
COPY --from=build /app/apps/server/prisma.config.ts ./
# Report PDF fonts (Noto Sans Tamil: English + Tamil)
COPY --from=build /app/apps/server/assets ./assets
COPY --from=build /app/apps/web/dist /app/web
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Bring the database schema up to date, then start.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
