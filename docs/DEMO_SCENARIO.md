# Scénario de démonstration · GESTION_MP (15 minutes)

> À imprimer et à garder à côté du PC. Les phrases en *italique* sont à dire (à adapter à votre façon de parler). Les étapes **[Clic]** sont les actions à l'écran.
> Préparation : `scripts\preparer-demo.ps1` exécuté et `docs\CHECKLIST_DEMO.md` cochée. Compte : **admin@admin.bf / Demo-GESTION-MP-2026!**
> Toutes les données affichées (BTP SAHEL SARL, marchés, prix) sont fictives : dites-le si on vous le demande.

---

## Minute 0 à 2 · Accueil et problème

**[Écran]** Page de connexion GESTION_MP déjà ouverte, PC tourné vers le client.

*« Merci de me recevoir. Avant de vous montrer quoi que ce soit, une question : l'an dernier, combien de dossiers votre entreprise a-t-elle perdus pour une raison administrative, et pas pour le prix ou la technique ? Une attestation CNSS expirée, un prix au-dessus de la mercuriale, un montant en lettres qui ne correspond pas aux chiffres ? »*

Laisser répondre. Noter le chiffre.

*« Un dossier rejeté, c'est l'achat du dossier, trois à cinq jours de travail, les impressions, les frais de caution. Comptez environ 500 000 FCFA, sans même parler du marché perdu. GESTION_MP est fait pour que ça n'arrive plus. Je vous montre en quinze minutes, et vous me direz si c'est utile pour vous. »*

---

## Minute 2 à 5 · Connexion, tableau de bord, licence

**[Clic]** Saisir l'email et le mot de passe, puis **Se connecter**.

*« Le logiciel est installé sur cet ordinateur. Il ne passe pas par Internet : je pourrais couper le Wi-Fi, tout continuerait à marcher. Chez vous, ce sera pareil, sur votre PC ou votre serveur. »*

**[Écran]** Tableau de bord.

**[Montrer]** la carte **Statut de la licence**, badge vert **Licence Active**.

*« La licence est liée à ce poste. Vos données, vos prix, vos marges restent dans vos murs. Personne d'autre n'y a accès, ni nous, ni un serveur à l'étranger. »*

**[Montrer]** la carte **Derniers dossiers** (AOO N°2026-042 et AOO N°2026-078).

*« Ici, vos marchés en cours. Par exemple ce marché de matériel informatique pour le Ministère de la Santé, et ce chantier de centre de santé à Bobo-Dioulasso. »*

---

## Minute 5 à 10 · Créer un marché et saisir l'offre

**[Clic]** **Nouveau marché** (menu de gauche).

*« Prenons un avis comme ceux que vous voyez dans le Quotidien des marchés publics. »* Si possible, utilisez un avis réel du secteur du client.

**[Clic]** Remplir :
- Titre : *Fourniture de mobilier de bureau* (ou l'objet de l'avis du client)
- Numéro du DAO : *AOO N°2026-150*
- Autorité contractante : *Ministère de la Santé*
- Date limite : dans 3 semaines
- Épicentre : **OUAGADOUGOU**
- Caution : *300 000*

**[Clic]** **Créer**. La page du marché s'ouvre.

*« Maintenant, la saisie de l'offre. C'est là que les erreurs coûtent cher. »*

**[Clic]** Article : **06.01 · Table de bureau en bois**, Quantité : **5**, Prix : **700000**.

**[Montrer]** le champ devient **rouge**, message **Dépassement** : prix au-dessus du maximum de la mercuriale (135 000 FCFA).

*« Votre collaborateur a fait une faute de frappe, ou il a mal lu la mercuriale. Avec Excel, personne ne le voit, et la commission rejette l'offre. Ici, le logiciel l'arrête tout de suite, avant le dépôt. »*

**[Clic]** Corriger le prix : **120000**. Le champ devient **vert**, **Conforme**.

*« Vert : vous êtes dans les clous. Et si le prix est trop bas, il passe en orange : la commission pourrait vous demander de justifier une offre anormalement basse, le logiciel vous prévient pour que vous prépariez vos factures. »*

**[Clic]** **Enregistrer la ligne**. Ajouter une 2e ligne : **05.20 · Imprimante laser**, Quantité **2**, Prix **150000** (vert), **Enregistrer la ligne**.

**[Montrer]** le tableau, les pastilles, le **Total HT**.

*« Et pour vos pièces administratives, le logiciel vérifie qu'elles seront encore valables à la date limite du marché, pas seulement aujourd'hui. »* (Option, 30 secondes : menu **Pièces SECOP**.)

---

## Minute 10 à 13 · Le dossier complet

**[Clic]** Bloc **Lettre de soumission et dossier complet** : **Lettre de Soumission**. Ouvrir le PDF.

*« La lettre de soumission, au modèle officiel, avec votre papier en-tête. Le montant TTC est écrit en chiffres et en lettres, en majuscules, toujours juste. Plus de risque d'écart entre les deux. »*

**[Clic]** **Télécharger le Dossier Complet (ZIP)**. Ouvrir le ZIP dans l'explorateur Windows.

**[Montrer]** les trois dossiers :
- **Enveloppe A · Administrative** : *« la lettre, la caution, la checklist des pièces SECOP avec leur état à la date limite »* (ouvrir `checklist.txt`) ;
- **Enveloppe B · Technique** : *« les modèles de note méthodologique, de CV, et la liste de vos références »* ;
- **Enveloppe C · Financière** : *« la lettre, le bordereau des prix et le détail quantitatif »* (ouvrir `dqe.csv` dans Excel : totaux HT, TVA, TTC).

*« Ce que votre équipe prépare en une demi-journée, vous l'avez en dix secondes, sans erreur de calcul. »*

---

## Minute 13 à 15 · Prix et proposition

*« Vous m'avez dit tout à l'heure que vous aviez perdu [chiffre noté] dossiers. À 500 000 FCFA le dossier, cela fait [montant]. »*

**[Montrer]** la grille (imprimée ou `docs/PLAN_PROSPECTION.md`, section 4).

*« Pour votre volume, je vous recommande l'offre [Starter à 250 000 / Pro à 600 000] FCFA par an, maintenance et mises à jour comprises. La formation de vos équipes prend deux à quatre heures. Vous pouvez payer par Orange Money, Moov Money ou virement, en une fois ou en deux fois. »*

*« Si vous confirmez cette semaine, je vous offre l'installation et la formation. Quel jour vous arrange pour l'installation ? »*

Avant de partir : fixer une date (installation ou rendez-vous avec le DAF), laisser la fiche tarifaire, envoyer la proposition par email le jour même.

---

**Si quelque chose ne marche pas pendant la démo** : rester calme, dire *« je vous montre sur un dossier déjà prêt »* et ouvrir le ZIP de la clé USB (`demo-sortie\`).
