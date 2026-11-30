FROM node:22-alpine

WORKDIR /app

# Copy only the package files first. Docker caches this layer, so
# `npm ci` re-runs only when dependencies change, not on every code change.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node src ./src

ENV NODE_ENV=production
EXPOSE 3000

# The official Node image ships a non-root "node" user. Running as non-root
# limits the damage if the app is ever compromised.
USER node

# Run node directly (not `npm start`) so it receives SIGTERM from Docker
# and the graceful shutdown in server.js runs.
CMD ["node", "src/server.js"]
