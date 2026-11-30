FROM node:22-alpine

WORKDIR /app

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

COPY backend/nest-cli.json backend/tsconfig*.json ./
COPY backend/src/ ./src/
COPY backend/scripts/ ./scripts/
RUN npm run build

EXPOSE 5000

CMD ["node", "dist/src/main.js"]
