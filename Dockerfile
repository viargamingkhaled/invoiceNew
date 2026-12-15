# Image for the VPS (Vercel does not use it). The VPS console builds it from git and
# provides the project's variables as .env.production for the build stage only.
FROM node:24-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json yarn.lock ./
COPY prisma ./prisma
RUN yarn install --frozen-lockfile
COPY . .
# Apply migrations like the Vercel build does, so that the "prisma db push" the console
# runs afterwards finds nothing to change. Without variables this is only a test build.
RUN if [ -f .env.production ]; then node --env-file=.env.production scripts/prisma-deploy.js; fi
RUN yarn next build && rm -rf .env.production .next/cache

FROM base
ENV NODE_ENV=production PORT=3000
# The console runs the prisma CLI in this image, so node_modules stays complete.
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node_modules/.bin/next", "start"]
