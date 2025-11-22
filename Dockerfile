FROM node:22-alpine

WORKDIR /app

# Install dependencies
COPY package.json yarn.lock ./
RUN yarn install

# Copy source
COPY . .

# Build TypeScript -> JS
RUN yarn build

ENV NODE_ENV=production
CMD ["yarn", "start"]