FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm ci --workspace=@businessfriend/shared --workspace=@businessfriend/api --include-workspace-root

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm --workspace=@businessfriend/shared run build
RUN npm --workspace=@businessfriend/api run prisma:generate
RUN npm --workspace=@businessfriend/api run build

EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
