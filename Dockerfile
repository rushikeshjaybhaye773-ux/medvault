FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/

RUN npm ci

COPY client ./client
COPY server ./server

RUN npm run build --workspace=server && npm run build --workspace=client

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=base /app/package.json /app/package-lock.json ./
COPY --from=base /app/server/package.json ./server/
COPY --from=base /app/server/dist ./server/dist
COPY --from=base /app/client/dist ./client/dist
COPY --from=base /app/node_modules ./node_modules

EXPOSE 5000
CMD ["node", "server/dist/index.js"]
