FROM node:20-bookworm-slim

# Chromium drives the providers; ffmpeg's ffprobe reads each stream's audio
# language so non-English tracks get skipped.
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium ffmpeg \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY server ./server
RUN mkdir -p dist

ENV PORT=8080 \
    CHROME_PATH=/usr/bin/chromium \
    STREAM_PREFERENCE=reliable \
    RESOLVE_CONCURRENCY=1 \
    CHROME_ARGS="--renderer-process-limit=1 --js-flags=--max-old-space-size=256"

EXPOSE 8080

CMD ["node", "server/index.mjs"]
