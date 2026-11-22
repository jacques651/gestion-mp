#!/bin/sh
# Partie 3.1 du manuel (conformité) · Construction de l'image : télécharge une fois les modèles (mise en page, tableaux,
# EasyOCR français) puis lance une conversion d'essai. L'image fonctionne ensuite hors-ligne.
# Au démarrage, le serveur télécharge d'abord ses modèles et ne répond qu'ensuite : sur une connexion lente (30 ko/s),
# cela peut prendre plus d'une heure. Attente maximale : 4 heures (OCR_ATTENTE_MAX, en secondes).
set -e
MAX=${OCR_ATTENTE_MAX:-14400}
/opt/ocr/bin/opendataloader-pdf-hybrid --host 127.0.0.1 --port 5002 --force-ocr --ocr-lang fr,en --log-level info &
PID=$!
i=0
until curl -sf http://127.0.0.1:5002/health >/dev/null; do
  # Serveur arrêté (téléchargement échoué) : inutile d'attendre davantage
  kill -0 $PID 2>/dev/null || { echo "Le serveur OCR s'est arrêté pendant le téléchargement des modèles (voir les lignes ci-dessus)."; exit 1; }
  i=$((i+5)); [ $i -gt "$MAX" ] && { echo "Serveur OCR injoignable après $MAX s"; kill $PID; exit 1; }
  [ $((i % 60)) -eq 0 ] && echo "Téléchargement des modèles OCR en cours... ($((i / 60)) min)"
  sleep 5
done
echo "Serveur OCR prêt. Conversion d'essai (modèles restants)..."
curl -sf -F "files=@/tmp/echantillon-scan.pdf" http://127.0.0.1:5002/v1/convert/file -o /dev/null --max-time "$MAX"
kill $PID
echo "Modèles OCR téléchargés."
