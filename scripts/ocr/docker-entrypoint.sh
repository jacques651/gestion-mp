#!/bin/sh
# Partie 3.1 du manuel (conformité) · Démarrage du conteneur : serveur OCR hybride (si installé) puis GESTION_MP
# Le serveur OCR n'écoute que sur 127.0.0.1 : il n'est jamais exposé hors du conteneur.
if [ -x /opt/ocr/bin/opendataloader-pdf-hybrid ]; then
  /opt/ocr/bin/opendataloader-pdf-hybrid --host 127.0.0.1 --port 5002 --force-ocr --ocr-lang fr,en --log-level warning \
    >> /app/data/ocr.log 2>&1 &
  echo "Serveur OCR lancé en arrière-plan (port 5002, journal : data/ocr.log)"
fi
exec node backend/dist/server.js
