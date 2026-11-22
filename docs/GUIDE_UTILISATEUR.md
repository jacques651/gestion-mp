# Guide Utilisateur · GESTION_MP v1.0

GESTION_MP vous aide à préparer vos offres pour les marchés publics au Burkina Faso : contrôle des prix par rapport à la mercuriale, suivi des pièces administratives, lettre de soumission et dossier complet prêts à imprimer.

Le logiciel fonctionne sur votre réseau, sans connexion Internet. Il s'ouvre dans votre navigateur à l'adresse **http://localhost:8080** (ou l'adresse indiquée par votre installateur).

---

## 1. Première connexion

### 1.1 Se connecter

1. Ouvrez **http://localhost:8080**. La page de connexion s'affiche.
2. Saisissez l'email et le mot de passe remis par votre installateur, puis cliquez sur **Se connecter**.
3. À la première connexion avec un mot de passe par défaut, le logiciel ouvre directement la page **Changer le mot de passe** : choisissez un mot de passe personnel (8 caractères minimum). Aucune autre page n'est accessible avant ce changement (voir la section **Sécurité**).

Pas encore de compte ? Cliquez sur **Créer un compte**. Le tout premier compte créé sur l'installation devient **Administrateur**.

### 1.2 Activer la licence

Tant que la licence n'est pas activée, les modules (marchés, pièces, mercuriale…) restent verrouillés.

1. Sur le **Tableau de bord**, carte **Statut de la licence**, cliquez sur **Gérer ma licence**.
2. Cliquez sur **Copier** à côté de l'**empreinte de ce poste** et envoyez-la à votre fournisseur (email, WhatsApp…).
3. Collez la **clé de licence** reçue (elle commence par `GMP1-`) et cliquez sur **Activer**.

Le badge passe au vert : **Licence Active**. Seul un compte Administrateur peut activer la licence.

### 1.3 Remplir la fiche entreprise

Menu **Mon entreprise** : renseignez l'adresse, le téléphone, l'email, la banque ou compagnie d'assurance qui délivre vos cautions et la qualité du signataire (par exemple « Directeur Général »), puis **Enregistrer**.

Ces informations apparaissent sur le papier en-tête et dans la signature de la lettre de soumission. Un champ laissé vide apparaît « · » dans la lettre.

---

## 2. Créer un marché

1. Cliquez sur **Nouveau marché** (menu de gauche ou tableau de bord).
2. Remplissez :
   - **Titre** : l'objet du marché, tel qu'écrit dans le DAO ;
   - **Numéro du DAO** : celui de la page de couverture ;
   - **Autorité contractante** et, si vous le connaissez, le nom de la **PRM** ;
   - **Date limite de dépôt** et **Épicentre d'exécution** ;
   - **Caution exigée** en F CFA.
3. Cliquez sur **Créer**. La page du marché s'ouvre.

Tous vos marchés sont listés dans **Soumissions**. Le bouton **Vérifier le dossier** indique si vos pièces administratives seront encore valables **à la date limite de dépôt**.

---

## 3. Saisir les lignes d'offre

Sur la page du marché, en bas, bloc **Ajouter une ligne** :

1. Choisissez l'**article** dans la liste (articles de la mercuriale pour l'épicentre du marché).
2. Saisissez la **quantité** et le **prix unitaire HT**.
3. Pendant la saisie, le logiciel compare votre prix à la mercuriale et colore le champ :

| Couleur | Signification | Que faire ? |
|---|---|---|
| **Vert** · Conforme | Prix dans les limites de la mercuriale | Rien, la ligne est correcte |
| **Rouge** · Dépassement | Prix supérieur au prix maximum | Baissez le prix : une offre au-dessus de la mercuriale risque d'être rejetée |
| **Orange** · Offre basse | Prix inférieur à 70 % du prix moyen | Vérifiez le prix et préparez une justification (offre anormalement basse) |
| **Gris** · Hors mercuriale | Article absent de la mercuriale | Justifiez le prix par une étude de marché ou des factures |

4. Cliquez sur **Enregistrer la ligne**. Elle s'ajoute au tableau, avec le total HT de l'offre en bas.

Les prix de référence viennent de la mercuriale importée par l'Administrateur (menu **Mercuriale**, fichier Excel ou CSV de l'ARCOP).

---

## 4. Générer le dossier de soumission

Sur la page du marché, bloc **Lettre de soumission et dossier complet** :

1. Vérifiez la **validité de l'offre** (90 jours par défaut), le lieu (**Fait à**) et cochez **Financement extérieur** si le marché est exonéré de TVA.
2. **Lettre de Soumission** : télécharge la lettre au format PDF, conforme au modèle du manuel, avec le montant TTC en chiffres et en lettres.
3. **Télécharger le Dossier Complet (ZIP)** : télécharge un dossier prêt à organiser en trois enveloppes :
   - **Enveloppe A · Administrative** : lettre de soumission, rappel de la caution, checklist des pièces SECOP (avec leur état à la date limite) ;
   - **Enveloppe B · Technique** : modèles de note méthodologique, de CV des experts, liste de vos références ;
   - **Enveloppe C · Financière** : lettre de soumission, bordereau des prix unitaires (BPU) et détail quantitatif estimatif (DQE), ouvrables dans Excel.
   - Le fichier **LISEZ_MOI.txt** récapitule le marché et les montants HT, TVA et TTC.

Les fichiers marqués « à remplacer » sont des modèles : remplacez-les par vos documents définitifs avant le dépôt. Imprimez, signez et cachetez la lettre.

Le **Tableau de bord** propose aussi un téléchargement rapide du ZIP pour vos trois derniers marchés.

---

## 5. Sécurité

**Changer le mot de passe par défaut, obligatoirement.**
Le compte remis à l'installation (`admin@admin.bf` / `Admin123!`) a un mot de passe connu de tous. À la première connexion, le logiciel vous oblige à le remplacer : tant que ce n'est pas fait, aucune page ni aucune donnée n'est accessible. Choisissez un mot de passe d'au moins 8 caractères, difficile à deviner (mélangez lettres, chiffres et symboles ; évitez le nom de l'entreprise ou une date de naissance). Vous pouvez le changer à tout moment : menu en haut à droite, **Changer le mot de passe**.

**Blocage après 5 erreurs.**
Après **5 mots de passe erronés de suite** pour une même adresse email, la connexion à ce compte est bloquée pendant **15 minutes** (message « Trop de tentatives. Réessayez dans 15 minutes. »). Cela empêche une personne malveillante d'essayer des mots de passe au hasard. Patientez 15 minutes, puis reconnectez-vous avec le bon mot de passe. Une connexion réussie remet le compteur à zéro. Les autres comptes ne sont pas concernés. Si le blocage se répète sans raison, prévenez votre administrateur : quelqu'un essaie peut-être d'accéder à votre compte.

**Ne partagez jamais vos identifiants.**
Chaque personne doit avoir son propre compte. Ne communiquez votre mot de passe à personne, ni par téléphone, ni par email, ni par WhatsApp : le fournisseur ne vous le demandera jamais. Ne l'écrivez pas sur un papier collé à l'écran. Cliquez sur **Déconnexion** (menu en haut à droite) avant de quitter un poste partagé.

---

## 6. FAQ

**Ma licence a expiré : que faire ?**
Le tableau de bord affiche « Licence non activée » et les modules sont verrouillés. Vos données ne sont pas perdues. Contactez votre fournisseur avec l'**empreinte de ce poste** (page **Gérer ma licence**), puis collez la nouvelle clé et cliquez sur **Activer**.

**Une pièce SECOP (ASF, CNSS…) est expirée : est-ce bloquant ?**
Oui, si elle est expirée à la **date limite de dépôt** du marché : votre offre risque d'être déclarée non conforme. Dans **Pièces SECOP**, la pièce apparaît en rouge (expirée) ou en orange (expire dans moins de 30 jours). Renouvelez-la auprès de l'administration concernée, puis ajoutez la nouvelle attestation avec sa date d'expiration. La vérification du marché repasse au vert.

**Le logiciel signale un « prix anormalement bas » : pourquoi ?**
Votre prix est inférieur à 70 % du prix moyen de la mercuriale. Ce n'est pas interdit, mais la commission peut vous demander de le justifier et rejeter l'offre si la justification est insuffisante. Vérifiez qu'il ne s'agit pas d'une erreur de saisie (un zéro oublié), puis préparez des éléments : factures fournisseurs, devis, explication de vos coûts.

---

*Assistance : contactez votre fournisseur GESTION_MP.*
