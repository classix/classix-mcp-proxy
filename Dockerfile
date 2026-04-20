# NodeJS version 20 / Alpine version 3.22
FROM node:20-alpine3.22
WORKDIR /app

# Copy package.json first to only build dependencies if they actually changed
COPY package.json .
COPY package-lock.json .
RUN npm cpi

# Copy source and remaining files and build
COPY . .
RUN npm run build

# Start server
EXPOSE 8080
CMD [ "npm"  "start" ]