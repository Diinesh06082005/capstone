
# FROM node:22-alpine

# WORKDIR /app

# # Copy package files
# COPY package.json package-lock.json ./

# # Install frontend dependencies
# RUN npm ci

# # Copy React source code
# COPY . .

# # Configure Vite to communicate with backend container
# RUN sed -i 's#http://localhost:5000#http://backend:5000#' vite.config.js

# # Expose Vite development server
# EXPOSE 5173

# # Start frontend
# CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]


FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install dependencies
RUN npm ci

# Copy frontend source code
COPY . .

# Expose Vite port
EXPOSE 5173

# Start Vite and allow external connections
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
