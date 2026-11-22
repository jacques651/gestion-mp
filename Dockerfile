# syntax=docker/dockerfile:1
# Partie 21.1 · Image On-Premise GESTION_MP (multi-stage)

# ---------- Étape 1 : compilation ----------
FROM node:22-alpine AS builder
WORKDIR /app

# Dépendances d'abord (meilleur cache Docker)
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
COPY shared/package.json shared/
RUN npm ci

# Sources puis build : backend (bundle esbuild → backend/dist) et frontend (→ backend/public)
COPY tsconfig.json ./
COPY shared/ shared/
COPY backend/ backend/
COPY frontend/ frontend/
RUN npm run build

# ---------- Étape 2 : exécution ----------
# Partie 3.1 du manuel (conformité) · Debian (glibc) et non Alpine : les roues Python de l'OCR (PyTorch, docling)
# n'existent pas pour musl. Python 3.11 est celui de Debian 12.
FROM node:22-bookworm-slim AS runner
WORKDIR /app

# OCR inclus par défaut (image d'environ 2 à 3 Go). Image légère sans OCR : docker compose build --build-arg AVEC_OCR=0
ARG AVEC_OCR=1

# Java (OpenDataLoader, mode natif) toujours ; Python et curl seulement avec l'OCR
RUN apt-get update \
 && apt-get install -y --no-install-recommends openjdk-17-jre-headless \
 && if [ "$AVEC_OCR" = "1" ]; then apt-get install -y --no-install-recommends python3 python3-venv curl; fi \
 && rm -rf /var/lib/apt/lists/*

# Serveur hybride OpenDataLoader (docling + EasyOCR), PyTorch version CPU (sans CUDA : plusieurs Go en moins)
ENV HOME=/home/node \
    HF_HOME=/opt/ocr/cache/huggingface \
    EASYOCR_MODULE_PATH=/opt/ocr/cache/easyocr
# Trois couches séparées : un échec au téléchargement des modèles ne refait plus l'installation pip (2 h sur
# une connexion lente). Le cache pip (--mount=type=cache) garde aussi les paquets déjà téléchargés entre deux builds.
RUN --mount=type=cache,target=/root/.cache/pip \
    if [ "$AVEC_OCR" = "1" ]; then \
      python3 -m venv /opt/ocr \
   && /opt/ocr/bin/pip install --default-timeout=300 --retries 20 torch torchvision --extra-index-url https://download.pytorch.org/whl/cpu; \
    fi
RUN --mount=type=cache,target=/root/.cache/pip \
    if [ "$AVEC_OCR" = "1" ]; then \
      /opt/ocr/bin/pip install --default-timeout=300 --retries 20 "opendataloader-pdf[hybrid]==2.5.22" \
   && mkdir -p /opt/ocr/cache && chown -R node:node /opt/ocr/cache; \
    fi
# Modèles (mise en page, tableaux, EasyOCR) : téléchargés au démarrage du serveur, avant qu'il réponde
COPY scripts/ocr/prechauffer.sh /tmp/prechauffer.sh
COPY scripts/ocr/echantillon-scan.pdf /tmp/echantillon-scan.pdf
RUN if [ "$AVEC_OCR" = "1" ]; then su node -s /bin/sh -c "sh /tmp/prechauffer.sh"; fi \
 && rm -f /tmp/prechauffer.sh /tmp/echantillon-scan.pdf

ENV NODE_ENV=production \
    PORT=3001 \
    DATA_DIR=/app/data \
    OCR_URL=http://127.0.0.1:5002 \
    HF_HUB_OFFLINE=1

# Dépendances de production uniquement (le frontend n'en a aucune : tout est compilé)
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
COPY shared/package.json shared/
RUN npm ci --omit=dev && npm cache clean --force

# Artefacts compilés
COPY --from=builder /app/backend/dist backend/dist
COPY --from=builder /app/backend/public backend/public
COPY scripts/ocr/docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

# Base PGlite persistante (montée en volume)
RUN mkdir -p /app/data && chown -R node:node /app/data
VOLUME ["/app/data"]
USER node

EXPOSE 3001
# Partie 3.1 du manuel (conformité) · Lance le serveur OCR (port 5002, interne) puis l'application
CMD ["/app/docker-entrypoint.sh"]
