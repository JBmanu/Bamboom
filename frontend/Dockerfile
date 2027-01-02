# frontend/Dockerfile  (build: docker build --build-arg APP=player -f Dockerfile frontend)
FROM node:26-alpine AS builder
ARG APP
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY common/package.json common/
COPY ${APP}/package.json ${APP}/
RUN npm ci --include-workspace-root -w ${APP} -w common
COPY common/src common/src
COPY ${APP}/tsconfig*.json ${APP}/vite.config.ts ${APP}/index.html ${APP}/
COPY ${APP}/src ${APP}/src
COPY ${APP}/resource ${APP}/resource
RUN npm run build -w ${APP}

FROM nginx:alpine AS runtime
ARG APP
RUN apk update && apk upgrade && rm -rf /var/cache/apk/*
# Each app has its own server: the player adds TLS and /api, the admin stays as it was.
COPY nginx/${APP}.conf /etc/nginx/conf.d/default.conf
# Empty on a computer; production mounts its own file over it.
COPY nginx/trusted-proxies/ /etc/nginx/trusted-proxies/
COPY --from=builder /app/${APP}/dist /usr/share/nginx/html
# 80 for the admin, 443 for the player.
EXPOSE 80 443
CMD ["nginx", "-g", "daemon off;"]