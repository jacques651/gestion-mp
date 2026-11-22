# Guide de déploiement client GESTION_MP

## 1. Prérequis du poste client

- Windows 11 64 bits sur processeur Intel/AMD, dans une version prise en charge par Docker Desktop. Windows Pro convient ; Windows Famille convient pour les conteneurs Linux avec WSL 2.
- Docker Desktop installé, démarré et configuré en mode **conteneurs Linux** avec WSL 2. Docker Compose doit être disponible via `docker compose`.
- Virtualisation matérielle activée et WSL version 2.1.5 ou plus récente.
- Au moins 8 Go de RAM pour Docker Desktop ; prévoir 16 Go pour utiliser confortablement l'OCR et garder une marge pour Windows (recommandation projet).
- Espace disque : prévoir la place pour l'image importée, la base et les sauvegardes. Une réserve de 20 Go est recommandée ; adapter à la taille réelle de l'image et des documents.
- PowerShell 5.1 ou plus récent, un navigateur et un accès en écriture à `C:\GESTION_MP`. Si ce dossier n'est pas accessible, utiliser `-Destination` dans un dossier local autorisé.
- Port TCP 8080 disponible.

Référence : [installation de Docker Desktop sous Windows](https://docs.docker.com/desktop/setup/install/windows-install/). Vérifier les prérequis et conditions d'utilisation Docker pour la version livrée. Docker Desktop n'est pas prévu pour Windows Server.

Internet peut être nécessaire pour installer Docker Desktop et WSL. Ensuite, le kit préconstruit fonctionne hors ligne, y compris l'OCR si ses modèles ont été intégrés à l'image. Aucun Node.js, Java ou Python n'est à installer chez le client.

## 2. Préparer la clé USB sur le poste du fournisseur

Utiliser une clé USB en exFAT ou NTFS, avec assez de place pour le fichier TAR. FAT32 limite la taille d'un fichier à 4 Go. Ne pas formater une clé contenant des fichiers à conserver.

Depuis PowerShell :

```powershell
Set-Location C:\Users\USER\GESTION_MP
npm test
npm run typecheck
docker compose build app
if ($LASTEXITCODE -ne 0) { throw 'Construction Docker échouée' }
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Preparer_Kit_Client.ps1
```

Le script exporte l'image courante, sans la reconstruire lui-même. La construction précédente est nécessaire pour inclure les dernières corrections. Elle peut être longue lors de la première installation des modèles OCR.

L'export réalisé correspond à :

```powershell
docker save -o H:\Kit_Client_GESTION_MP\gestion-mp.tar gestion-mp:latest
```

La lettre de lecteur peut changer : passer `-Destination E:\Kit_Client_GESTION_MP` si nécessaire. Le dossier cible doit être vide ; pour une autre livraison, choisir un nouveau dossier.

Le kit contient :

```text
Kit_Client_GESTION_MP/
  gestion-mp.tar
  gestion-mp.sha256
  docker-compose.yml
  Lancer_GESTION_MP.ps1
  GUIDE_DEPLOIEMENT_CLIENT.md
  data/
```

Le dossier `data` est vide par défaut pour un nouveau client. Il sera initialisé au premier lancement. Pour livrer une base préparée pour ce client uniquement, passer `-SourceDonnees C:\Sauvegardes\Client_A\data` avec une copie faite serveur arrêté. Ne pas copier une base PGlite ouverte. Ne jamais livrer la base personnelle du développeur, les données d'un autre client ou le dossier `licence-fournisseur`.

La base PGlite est un **dossier** `data\marches-publics.db`, pas un fichier SQLite. La sauvegarde de tout `data` conserve aussi les documents, les sessions et l'identité de licence. Une copie de l'identité d'une autre installation ne doit pas servir à créer un nouveau client.

## 3. Installer chez le client

1. Installer Docker Desktop et WSL, redémarrer Windows si demandé.
2. Démarrer Docker Desktop et attendre que le moteur soit prêt.
3. Brancher la clé USB et ouvrir PowerShell dans `Kit_Client_GESTION_MP`.
4. Vérifier les prérequis :

```powershell
docker version
docker compose version
docker info --format '{{.OSType}}'
```

La dernière commande doit afficher `linux`.

5. Lancer :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\Lancer_GESTION_MP.ps1
```

Le script vérifie l'intégrité du TAR, charge l'image, copie le fichier Compose et les données initiales dans `C:\GESTION_MP`, arrête l'ancienne instance gérée par le projet Compose `gestion_mp`, sauvegarde les données existantes à froid puis démarre sans téléchargement ni construction. Il attend `/api/health` avant d'ouvrir [GESTION_MP](http://localhost:8080).

Le logiciel fonctionne ensuite depuis le disque local : la clé USB peut être retirée. Un second lancement conserve les données et crée une nouvelle sauvegarde. Ne pas lancer simultanément deux installations utilisant le même dossier `data`. Si une autre instance utilise le nom de conteneur `gestion-mp` ou le port 8080, identifier cette instance avant de procéder.

Pour changer le dossier d'installation :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\Lancer_GESTION_MP.ps1 -Destination D:\GESTION_MP
```

Toujours reprendre le même dossier lors des mises à jour. Ne pas utiliser le dossier du kit USB comme destination.

## 4. Connexion et licence

Sur une installation vide, cliquer sur **Créer un compte**. Choisir l'email et le mot de passe du client : le premier compte devient Administrateur. Il n'existe pas d'identifiants par défaut pour ce mode. Pour une installation avec des données existantes, utiliser le compte déjà créé ; le script ne réinitialise aucun mot de passe.

Pour une démonstration uniquement, sur une installation entièrement vide :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\Lancer_GESTION_MP.ps1 -Demonstration
```

Ce mode utilise le seed existant et crée des données fictives. Identifiants : `admin@admin.bf` / `Admin123!`. Le changement du mot de passe est obligatoire à la première connexion. Ne pas utiliser ce mode pour initialiser les données réelles du client.

Après connexion, ouvrir **Licence**, relever l'empreinte et la transmettre au fournisseur. Celui-ci génère une licence pour ce client ; l'administrateur l'active dans l'application. Une API métier bloquée par `LICENCE_REQUISE` avant cette activation est normale.

## 5. Vérification sur un PC vierge

Effectuer cette recette sur un autre PC ou une machine virtuelle compatible Docker Desktop. Une vérification sur le poste de développement ne remplace pas cet essai.

1. Vérifier Docker Desktop et le mode Linux comme indiqué plus haut.
2. Installer avec le script depuis la clé USB.
3. Vérifier que [la page de connexion](http://localhost:8080) s'ouvre.
4. Créer le compte administrateur, activer sa licence et compléter Mon entreprise.
5. Importer un DAO natif et vérifier les métadonnées, les quantités et l'absence de balises HTML. Essayer un scan si l'OCR est inclus.
6. Créer un marché, enregistrer des lignes et télécharger une lettre PDF et le dossier ZIP.
7. Relancer le script avec le même dossier : vérifier que les données et les identifiants sont conservés.
8. Retirer la clé, redémarrer Windows, démarrer Docker Desktop et vérifier l'accès à l'application.
9. Tester hors connexion après installation des prérequis.

## 6. Diagnostic, sauvegarde et reprise

Depuis `C:\GESTION_MP`, utiliser toujours le même nom de projet :

```powershell
docker compose --project-name gestion_mp ps
docker compose --project-name gestion_mp logs --tail 100 app
Invoke-RestMethod http://localhost:8080/api/health
```

- Docker ne répond pas : démarrer Docker Desktop puis relancer le script.
- Port 8080 occupé ou nom de conteneur déjà utilisé : identifier l'application en conflit, sans supprimer ses données.
- TAR invalide : refaire l'export et la copie USB.
- Pas d'accès à `C:\GESTION_MP` : choisir une destination locale accessible avec `-Destination`.
- Le logiciel ne démarre pas après une mise à jour : conserver les journaux et la sauvegarde avant toute intervention.

Les sauvegardes automatiques se trouvent dans `C:\GESTION_MP\sauvegardes`. Pour une sauvegarde manuelle, arrêter le serveur, copier **tout** `data`, puis redémarrer :

```powershell
docker compose --project-name gestion_mp stop app
if ($LASTEXITCODE -ne 0) { throw 'Arrêt échoué : ne pas copier la base ouverte' }
$copieClient = 'C:\Sauvegardes\GESTION_MP_' + (Get-Date -Format yyyyMMdd_HHmmss)
Copy-Item -LiteralPath .\data -Destination $copieClient -Recurse
docker compose --project-name gestion_mp start app
```

Pour restaurer, arrêter le serveur, mettre le `data` actuel de côté et remettre la sauvegarde complète à sa place, puis démarrer. Ne pas fusionner deux dossiers PGlite. Si une migration est incompatible avec l'ancienne version, restaurer ensemble la sauvegarde et l'image Docker de cette version. Le kit ne réalise pas de retour arrière automatique.
