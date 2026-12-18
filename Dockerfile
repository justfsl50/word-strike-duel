FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY server.js index.html README.md ./
COPY assets ./assets
COPY data ./data
COPY src ./src
COPY styles ./styles

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
