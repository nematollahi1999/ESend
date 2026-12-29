# The app as it runs on a server: the Go server and the Node renderer in one container,
# started by the same script as on a developer's computer. See deploy/compose.yaml.

FROM golang:1.27.5-bookworm AS go

# The same Linux and Node as the app runs on: some packages hold built programs.
FROM node:26-bookworm-slim AS build
COPY --from=go /usr/local/go /usr/local/go
ENV PATH=/usr/local/go/bin:$PATH CGO_ENABLED=0 CI=true
# Go fetches its packages over TLS, and this Linux comes without what that needs.
RUN apt-get update && apt-get install --yes --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@12.30.1
WORKDIR /src
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @mail/web build
# Then only the packages the renderer asks for as it runs, at the versions of the lock file.
RUN find . -name node_modules -type d -prune -exec rm -rf {} + && pnpm install --prod --frozen-lockfile --filter @mail/web

FROM node:26-bookworm-slim
# The mail server and the picture store are reached over TLS, which needs these.
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
WORKDIR /app/apps/web
# Laid out as in the repository: the packages are links into the folder at the top.
COPY --from=build /src/node_modules /app/node_modules
COPY --from=build /src/apps/web/node_modules ./node_modules
COPY --from=build /src/apps/web/package.json ./
COPY --from=build /src/apps/web/scripts/start.ts ./scripts/
COPY --from=build /src/apps/web/dist/server ./dist/server
COPY --from=build /src/apps/web/dist/renderer ./dist/renderer
COPY --from=build /src/apps/web/dist/builder ./dist/builder
# Uploaded pictures, where there is no store for them. A volume made here is the app's own.
RUN mkdir -p /data/images && chown node:node /data/images
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3040 IMAGE_DIR=/data/images
EXPOSE 3040
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/sign-in').then((r)=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "scripts/start.ts"]
