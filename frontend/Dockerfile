FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY index.html vite.config.ts tsconfig*.json postcss.config.js tailwind.config.js ./
COPY src ./src
COPY public ./public

# Optional Vite public configuration for standalone builds.
RUN --mount=type=secret,id=frontend_env,target=/app/.env npm run build

FROM nginx/nginx-unprivileged:stable-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
USER 101

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
