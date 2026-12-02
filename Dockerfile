FROM node:22-slim

WORKDIR /usr/src/app

# Install openssl for Prisma and ca-certificates for TLS
RUN apt-get update && apt-get install -y openssl ca-certificates python3 make g++ && rm -rf /var/lib/apt/lists/*

# Copy dependency manifests
COPY package*.json ./
COPY src/database/prisma/schema.prisma ./src/database/prisma/schema.prisma

# Install all dependencies (also triggers postinstall prisma generate)
RUN npm ci

# Chromium for the study-champ renderer, plus color emoji fonts for names
RUN apt-get update && apt-get install -y fonts-noto-color-emoji && rm -rf /var/lib/apt/lists/*
RUN npx playwright install --with-deps chromium

# Copy full application source
COPY . .

# Ensure Prisma client is generated
RUN npx prisma generate --schema=src/database/prisma/schema.prisma

ENV NODE_ENV=production

EXPOSE 3000

CMD ["node", "src/index.js"]
