FROM node:22-alpine AS document-pdf

WORKDIR /build/rippotai-erp-frontend
COPY rippotai-erp-frontend/package*.json ./
RUN npm ci
COPY rippotai-erp-frontend/ ./
RUN npm run build:document-pdf

FROM node:22-alpine

WORKDIR /app

# Install Chromium and its runtime dependencies
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont

ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

COPY backend/package*.json ./

RUN npm ci

COPY backend/ ./

RUN npm run build
COPY --from=document-pdf /build/backend/generated/document-pdf ./generated/document-pdf

EXPOSE 5000

CMD ["node", "dist/src/main.js"]
