# GestionMP.exe : installation sans Docker

GestionMP.exe est un programme Windows autonome : il contient Node.js 22, le serveur, les pages et la base
de données (PGlite). Aucun Docker, aucune installation, aucun droit administrateur.

## 1. Compiler (poste du fournisseur)

Dans le dossier `GESTION_MP`, double-cliquez sur **`build.bat`**. Il :

1. installe l'outil de packaging `@yao-pkg/pkg` la première fois ;
2. compile le logiciel (`npm run build`) ;
3. crée **`GestionMP.exe`** (environ 100 Mo ; la première fois, Node.js pour Windows est téléchargé, environ 40 Mo) ;
4. prépare le dossier **`Livraison_GestionMP`** : l'exe, et `runtime\java` (Java portable pour l'import des DAO)
   s'il est déjà dans le cache du kit portable (`.cache-kit`).

À refaire après chaque modification du code.

## 2. Ce qu'il faut livrer au client

Le dossier **`Livraison_GestionMP`** complet :

```
Livraison_GestionMP\
  GestionMP.exe        le logiciel
  runtime\java\        Java portable (facultatif, nécessaire pour importer des DAO en PDF)
```

Ne livrez jamais le dossier `licence-fournisseur` (clé privée). Pas de dossier `data` à livrer : il est créé au
premier lancement. Pour remplacer une version, ne remplacez que `GestionMP.exe` : `data` reste intact.

## 3. Prérequis

- Windows 10 ou 11, 64 bits, 4 Go de RAM.
- Pas de Docker, pas de WSL, pas de virtualisation.
- Java uniquement pour l'import des DAO : fourni dans `runtime\java`, sinon Java 11 ou plus récent installé.
- L'OCR des DAO scannés n'est pas inclus dans l'exe (option Docker ou kit portable).

## 4. Lancer

1. Copiez `Livraison_GestionMP` sur le disque du PC (par exemple `C:\GestionMP`), pas sur une clé USB.
2. Double-cliquez sur **`GestionMP.exe`** : une fenêtre noire s'ouvre (journal du serveur), puis le navigateur
   s'ouvre sur **http://localhost:8080**.
3. Premier lancement : cliquez sur « Créer un compte » (le premier compte est administrateur), puis activez la
   licence avec l'empreinte affichée sur la page Licence.
4. Le dossier **`data`** est créé à côté de l'exe : base, licence, logos, pièces SECOP. **Sauvegardez ce dossier.**

Pour arrêter : dans la fenêtre noire, appuyez sur **Ctrl+C** (arrêt propre de la base), ou fermez-la.
Si GestionMP.exe est relancé alors qu'il tourne déjà, il ouvre simplement le navigateur.

Démarrage automatique : placez un raccourci de `GestionMP.exe` dans le dossier ouvert par `Win + R` puis `shell:startup`.

## 5. En cas de problème

| Symptôme | Cause probable | Solution |
|---|---|---|
| Windows SmartScreen bloque l'exe | Programme non signé | « Informations complémentaires » puis « Exécuter quand même » |
| L'antivirus supprime l'exe | Faux positif courant pour les exe Node.js | Ajouter une exclusion pour le dossier |
| « Le moteur d'analyse (Java) est introuvable » à l'import d'un DAO | `runtime\java` absent | Copier `runtime\java` à côté de l'exe ou installer Java 11+ |
| Le navigateur ne s'ouvre pas | Port 8080 pris par un autre programme | Arrêter l'autre programme (ancienne version Docker par exemple) |
