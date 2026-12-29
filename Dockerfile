# Multi-stage: build the static app, then serve it with nginx (which also proxies /api to the
# backend — see nginx.conf). CLAUDE.md: Docker Compose, on-premises, no cloud services.

FROM node:20-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# .env.production (gitignored, real secrets never committed) is read here, at build time —
# Vite bakes VITE_-prefixed vars into the bundle. Not present in dev/CI: falls back to "/api".
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
