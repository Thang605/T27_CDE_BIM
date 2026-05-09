FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY server/package.json server/
RUN npm ci --workspace=server --include-workspace-root
COPY server/ server/
COPY server/prisma/ server/prisma/
RUN npx prisma generate --schema=server/prisma/schema.prisma
RUN npm run build --workspace=server

FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache dumb-init
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/server/dist ./dist
COPY --from=builder /app/server/prisma ./prisma
COPY --from=builder /app/server/node_modules/.prisma ./node_modules/.prisma
RUN mkdir -p /app/uploads /app/fragments
EXPOSE 3001
USER node
ENTRYPOINT ["dumb-init", "--"]
CMD ["sh", "-c", "npx prisma migrate deploy --schema=prisma/schema.prisma && node dist/index.js"]
