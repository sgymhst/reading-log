# AWS に置く成果物を作る。commit 済みのファイルを展開したフォルダを context にする(scripts/deploy.ps1)。
# Node.js の版は infra/app/variables.tf の node_version とそろえる
FROM node:26.13.1-bookworm-slim AS build
WORKDIR /build
COPY . .
RUN npm ci --no-audit --no-fund
# NEXT_PUBLIC_DEMO_NOTICE: 試用版の注意を画面に出す(app/demo-notice.tsx)
ENV BUILD_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_DEMO_NOTICE=1
RUN npm run build

# app: サーバー本体 / migrate: マイグレーション / install.sh: EC2 での反映
RUN mkdir -p /pkg/app/.next /pkg/migrate \
  && cp -r .next/standalone/. /pkg/app/ \
  && cp -r .next/static /pkg/app/.next/static \
  && cp scripts/aws/install.sh /pkg/ \
  && cp scripts/aws/migrate.mjs /pkg/migrate/ \
  && cp -r drizzle /pkg/migrate/drizzle
# マイグレーションに要る2つだけを、手元と同じ版で入れる
RUN cd /pkg/migrate \
  && echo '{"private":true}' > package.json \
  && npm install --no-audit --no-fund \
    "drizzle-orm@$(node -p "require('/build/node_modules/drizzle-orm/package.json').version")" \
    "pg@$(node -p "require('/build/node_modules/pg/package.json').version")"
RUN tar -czf /release.tar.gz -C /pkg .

FROM scratch
COPY --from=build /release.tar.gz /
