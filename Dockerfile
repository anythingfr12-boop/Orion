FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
# Hosts that route HTTP traffic read $PORT (the dashboard listens on it)
EXPOSE 3000
USER node
CMD ["node", "index.js"]
