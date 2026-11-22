# Déploiement On-Premise — GESTION_MP

## 0. Installation automatique (recommandée)
Depuis le dossier du projet livré, dans PowerShell :
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\installer-client.ps1
```
Le script vérifie Docker Desktop, copie le logiciel dans `C:\GESTION_MP` (sans jamais copier `licence-fournisseur\`), le construit, le démarre, crée le compte `admin@admin.bf / Admin123!` avec des données de démonstration, affiche l'empreinte du poste et ouvre le navigateur.
Option `-SansDemo` : aucun compte ni donnée de démonstration (le premier compte créé devient Administrateur).
Changez le mot de passe par défaut dès la première connexion (un bandeau le rappelle).

Guide pour les utilisateurs : `docs/GUIDE_UTILISATEUR.md`.

## 0 bis. Import de DAO (PDF)
L'image Docker inclut Node.js 22 et un environnement Java 17 (moteur OpenDataLoader PDF, mode natif, sans Internet). Seuls les DAO **natifs** (texte sélectionnable, par exemple téléchargés sur le site de la DGCMEF) sont analysés ; un DAO scanné est refusé avec un message clair.
Hors Docker (développement), installez Java 11 ou plus et Node.js 22.13 ou plus.

## 0 ter. DAO scannés (OCR)

Les DAO natifs (texte sélectionnable) sont lus en mode natif, en 2 secondes environ. Un DAO **scanné** (photo, impression numérisée) passe automatiquement par l'OCR, et seulement dans ce cas.

- **Docker** : l'OCR est inclus dans l'image (2 à 3 Go, modèles téléchargés pendant la construction, puis fonctionnement hors-ligne). Image légère sans OCR : `docker compose build --build-arg AVEC_OCR=0`.
- **Sans Docker (Windows)** : `powershell -ExecutionPolicy Bypass -File scripts\installer-ocr.ps1 -DemarrageAuto` (Python 3.11 ou plus récent requis).
- Durée : 10 à 30 secondes par page sur un poste ordinaire. Le texte OCR doit être relu avant de créer le marché.
- Qualité du scan : 300 DPI, page à plat et bien éclairée.

## 1. Prérequis
- Docker Desktop installé et démarré (Windows, macOS ou Linux).
- Le dossier du projet `GESTION_MP` copié sur la machine serveur.
- Internet est nécessaire **uniquement** pour la première construction de l'image (téléchargement de Node et des paquets npm). Ensuite, le logiciel fonctionne entièrement hors-ligne.

## 2. Lancer le logiciel
Dans un terminal ouvert dans le dossier `GESTION_MP` :
```powershell
docker compose up -d --build
```
(Sur les anciennes installations : `docker-compose up -d --build`.)

Vérifier que le conteneur tourne :
```powershell
docker ps
```
La ligne `gestion-mp` doit afficher `Up`.

## 3. Accéder au logiciel
- Sur la machine serveur : http://localhost:8080
- Depuis un autre poste du réseau local : http://ADRESSE-IP-DU-SERVEUR:8080

## 3 bis. Comptes et sécurité
- Au premier accès, cliquez sur « Créer un compte » : le **premier compte** créé devient **Administrateur** (seul autorisé à importer la mercuriale). Les comptes suivants sont « Soumissionnaire ».
- Chaque compte est lié à une entreprise : il ne voit que ses propres pièces SECOP et ses marchés.
- Une entreprise créée avant l'authentification (même IFU) est rattachée au premier compte qui s'inscrit avec cet IFU.
- La clé de signature des sessions est générée automatiquement au premier démarrage dans `data/jwt-secret`. Ne communiquez jamais ce fichier. Pour imposer votre propre clé, ajoutez `JWT_SECRET=<longue valeur aléatoire>` dans la section `environment` de `docker-compose.yml`.
- Supprimer `data/jwt-secret` déconnecte tous les utilisateurs (ils devront se reconnecter).

## 4. Sauvegarder
Toutes les données sont dans le dossier `data/` (fichier de base `marches-publics.db`).
Pour une sauvegarde fiable, arrêtez d'abord le logiciel :
```powershell
docker compose stop
Copy-Item -Recurse data "sauvegardes\data_$(Get-Date -Format yyyy-MM-dd_HHmm)"
docker compose start
```
Pour restaurer : arrêter, remplacer le dossier `data/` par la copie, relancer.

## 5. Mettre à jour
1. Faire une sauvegarde (étape 4).
2. Remplacer les fichiers du projet par la nouvelle version (sans toucher à `data/` ni `sauvegardes/`).
3. Relancer :
```powershell
docker compose up -d --build
```

## 6. Commandes utiles
| Action | Commande |
|---|---|
| Voir les journaux | `docker compose logs -f` |
| Arrêter | `docker compose down` (les données restent dans `data/`) |
| Redémarrer | `docker compose restart` |
