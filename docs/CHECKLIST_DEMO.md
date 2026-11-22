# Checklist avant la démonstration · GESTION_MP

> À faire **30 minutes avant** chaque démonstration. Cochez chaque ligne.

## La veille (ou le matin)

- [ ] `scripts\preparer-demo.ps1` exécuté sans erreur ; message « PC de démonstration prêt » affiché.
- [ ] Un **avis d'appel d'offres réel** du secteur du client relevé dans le Quotidien des marchés publics (dgcmef.gov.bf).
- [ ] Le **scénario de démo** (`docs/DEMO_SCENARIO.md`) est **imprimé**.
- [ ] La **fiche tarifaire** et 2 propositions commerciales vierges sont imprimées.
- [ ] Une **clé USB** contient le dossier `demo-sortie\` (ZIP du dossier complet et lettre PDF) et le guide utilisateur (`docs\GUIDE_UTILISATEUR.md`).

## 30 minutes avant

### Matériel
- [ ] Le PC est **chargé (batterie supérieure à 80 %)** et le chargeur est dans le sac.
- [ ] Une souris est branchée (plus confortable que le pavé tactile devant un client).
- [ ] Les notifications sont coupées (mode « Ne pas déranger », messageries fermées).
- [ ] Luminosité de l'écran au maximum.

### Logiciel
- [ ] **Docker Desktop est lancé** (icône de la baleine stable, sans animation).
- [ ] Le **navigateur est ouvert sur `http://localhost:8080`** et la page de connexion s'affiche.
- [ ] Connexion testée avec **admin@admin.bf / Demo-GESTION-MP-2026!**, puis déconnexion.
- [ ] Le tableau de bord affiche **Licence Active** (badge vert).
- [ ] Les marchés **AOO N°2026-042** et **AOO N°2026-078** apparaissent dans **Derniers dossiers**.
- [ ] Un téléchargement de ZIP testé sur un marché (le dossier Téléchargements s'ouvre).
- [ ] Excel (ou LibreOffice) s'ouvre correctement sur un fichier `.csv`.
- [ ] Le Wi-Fi peut être coupé : la démonstration fonctionne **hors-ligne** (argument à montrer si besoin).

### Sur place
- [ ] Le nom et le rôle de chaque personne présente sont notés (DG, DAF, chargé des marchés).
- [ ] Le volume de soumissions par an et le nombre de dossiers perdus sont demandés en début de rendez-vous.

## En cas de problème

| Problème | Solution rapide |
|---|---|
| La page ne s'ouvre pas | Vérifier Docker Desktop, puis `docker compose up -d` dans le dossier du projet ; patienter 30 secondes |
| « Licence non activée » | Relancer `scripts\preparer-demo.ps1` sur le PC qui détient la clé du fournisseur, ou montrer le ZIP de la clé USB |
| Mot de passe refusé | Relancer `scripts\preparer-demo.ps1` (il remet le mot de passe de démo) |
| « Trop de tentatives » | `docker compose restart app` (remet le compteur à zéro), puis se reconnecter |
| Tout est bloqué | Ouvrir les fichiers de la clé USB et dérouler la démonstration sur le ZIP déjà prêt |
