FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY web ./web
RUN mkdir /poc-data && chown node:node /poc-data
USER node
CMD ["node", "src/main.mjs"]
