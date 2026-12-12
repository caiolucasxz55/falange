# Build de producao do Next, para a instancia estavel ter tela sem
# `npm run dev`. `output: "standalone"` (next.config.ts) poe em
# .next/standalone so o que o servidor precisa, com um server.js proprio.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
# NEXT_PUBLIC_* entram no bundle NA HORA DO BUILD: mudar depois nao tem
# efeito. Por isso a porta do MCP que o painel "Conectar sua IA" mostra
# chega como build arg, a partir do PORTA_MCP do compose.
ARG NEXT_PUBLIC_PORTA_MCP=8765
ENV NEXT_PUBLIC_PORTA_MCP=$NEXT_PUBLIC_PORTA_MCP \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# O standalone nao copia os estaticos: o server.js os serve se estiverem
# ao lado dele (ver a doc de `output` do Next).
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
