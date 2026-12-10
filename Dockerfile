
FROM node:22-bookworm-slim

WORKDIR /app

# Install Python and system dependencies
RUN apt-get update && apt-get install -y \
    python3 \
    python3-venv \
    python3-pip \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Create Python virtual environment
RUN python3 -m venv /app/.venv

# Install Python dependencies
COPY requirements-docker.txt .

RUN /app/.venv/bin/pip install --no-cache-dir --upgrade pip && \
    /app/.venv/bin/pip install --no-cache-dir -r requirements-docker.txt

# Install Node.js dependencies
COPY package.json package-lock.json ./

RUN npm ci --omit=dev

# Copy backend source code
COPY server/ ./server/

# Copy ML models and supporting files
COPY cnn_model.keras .
COPY autoencoder_model.keras .
COPY tabular_model.keras .
COPY replay_buffer.npz .
COPY live_feedback_log.csv .
COPY demo_test_samples/ ./demo_test_samples/

# Backend configuration
ENV PORT=5000
ENV PYTHONUNBUFFERED=1
ENV TF_CPP_MIN_LOG_LEVEL=3

EXPOSE 5000

CMD ["npm", "start"]
