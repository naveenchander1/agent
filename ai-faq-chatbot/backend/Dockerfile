FROM node:20-slim

WORKDIR /app

# Copy package files and install dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install tsx

# Copy source code and knowledge base
COPY src/ ./src/
COPY tsconfig.json ./
COPY knowledge-base/ ./knowledge-base/

# Copy vector cache if it exists (avoids re-embedding on first run)
COPY .vector-cache/ ./.vector-cache/

EXPOSE 3000

CMD ["npx", "tsx", "src/server.ts"]
