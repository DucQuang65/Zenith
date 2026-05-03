# Use Node.js 18 alpine as base image
FROM node:18-alpine

# Create app directory
WORKDIR /app

# Install build dependencies (needed for some npm packages like bcrypt if used, or just good practice)
RUN apk add --no-cache python3 make g++

# Copy package files first for better caching
COPY package*.json ./

# Install production dependencies
RUN npm ci --only=production

# Copy the rest of the application code
COPY . .

# Set environment to production
ENV NODE_ENV=production

# Expose the API port
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
