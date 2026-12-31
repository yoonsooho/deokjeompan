FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
# 설치 스크립트를 돌리지 않는다. 돌리면 npm이 better-sqlite3를 직접 빌드하려다 Python이 없어 실패한다. 완성된 파일은 패키지 안에 있다.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY apps apps
COPY packages packages
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && mkdir -p /app/data /app/apps/web/.next/cache && chown -R node:node /app/data /app/apps/web/.next
ENV NODE_ENV=production
USER node
