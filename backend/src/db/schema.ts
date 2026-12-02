// Partie 15.1 · Schéma de la base (Drizzle ORM + PGlite)
import {
  pgTable, serial, varchar, text, integer, boolean, numeric, date, timestamp, uniqueIndex,
} from 'drizzle-orm/pg-core';

// Entreprises soumissionnaires
export const entreprises = pgTable('entreprises', {
  id: serial('id').primaryKey(),
  raisonSociale: varchar('raison_sociale', { length: 255 }).notNull(),
  // Inscription simplifiée : IFU facultatif à la création du compte, saisi ensuite dans « Fiche de l’entreprise »
  ifu: varchar('ifu', { length: 50 }).unique(),
  rccm: varchar('rccm', { length: 50 }),
  regimeImposition: varchar('regime_imposition', { length: 10 }).notNull().default('RNI'),
  statutJeunePme: boolean('statut_jeune_pme').notNull().default(false),
  // Partie 5 du manuel · informations du papier en-tête et de la signature
  adresse: varchar('adresse', { length: 255 }),
  telephone: varchar('telephone', { length: 50 }),
  email: varchar('email', { length: 100 }),
  banqueCaution: varchar('banque_caution', { length: 100 }),
  qualiteSignataire: varchar('qualite_signataire', { length: 100 }),
  // Partie 4 · En-tête personnalisé (texte sous le logo) : lettre de soumission, page de garde et CV
  enteteTexte: varchar('entete_texte', { length: 400 }),
  // Étape 3 · Formulaire de renseignements sur la société et papier en-tête des formulaires
  anneeEnregistrement: integer('annee_enregistrement'),
  categorie: varchar('categorie', { length: 60 }),
  promoteurNom: varchar('promoteur_nom', { length: 150 }),
  promoteurSexe: varchar('promoteur_sexe', { length: 10 }),
  signataireNom: varchar('signataire_nom', { length: 150 }),
  comptesBancaires: varchar('comptes_bancaires', { length: 400 }),
  // Procuration · Personne qui signe l'offre à la place du gérant (vide : le gérant signe, pas de procuration)
  mandataireNom: varchar('mandataire_nom', { length: 150 }),
  mandataireQualite: varchar('mandataire_qualite', { length: 100 }),
  // Fiche entreprise complète (assistant de démarrage)
  formeJuridique: varchar('forme_juridique', { length: 60 }),
  capitalSocial: varchar('capital_social', { length: 60 }),
  numeroCnss: varchar('numero_cnss', { length: 50 }),
  telephone2: varchar('telephone2', { length: 50 }),
  siteWeb: varchar('site_web', { length: 150 }),
  boitePostale: varchar('boite_postale', { length: 100 }),
  domainesActivite: varchar('domaines_activite', { length: 400 }),
  // Dossier modèle · textes types modifiables (JSON : ESSS, ORGANISATION, METHODE)
  textesTypes: text('textes_types'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Pièces administratives SECOP · typePiece : ASF | CNSS | ANPE | ATT_SOU
export const piecesSecop = pgTable('pieces_secop', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  typePiece: varchar('type_piece', { length: 50 }).notNull(),
  numeroAttestation: varchar('numero_attestation', { length: 100 }),
  dateDelivrance: date('date_delivrance'),
  dateExpiration: date('date_expiration').notNull(),
  fichierPdfPath: varchar('fichier_pdf_path', { length: 255 }),
  statutValidite: varchar('statut_validite', { length: 20 }).default('VALIDE'),
});

// Partie 13.3 · Mercuriale des prix (une version par article / épicentre / année)
export const mercurialePrix = pgTable(
  'mercuriale_prix',
  {
    id: serial('id').primaryKey(),
    codeArticle: varchar('code_article', { length: 50 }).notNull(),
    designation: text('designation').notNull(),
    unite: varchar('unite', { length: 50 }).notNull(),
    epicentre: varchar('epicentre', { length: 50 }).notNull(),
    anneeVersion: integer('annee_version').notNull(),
    prixMinimum: numeric('prix_minimum', { precision: 15, scale: 2 }).notNull(),
    prixMoyen: numeric('prix_moyen', { precision: 15, scale: 2 }).notNull(),
    prixMaximum: numeric('prix_maximum', { precision: 15, scale: 2 }).notNull(),
    // Historique : version (import) à laquelle appartient l'article
    versionId: integer('version_id').references(() => mercurialeVersions.id),
  },
  (t) => [uniqueIndex('mercuriale_article_version_uq').on(t.codeArticle, t.versionId)]
);

// Historique des mercuriales : une version par import (la plus récente d'un épicentre est en vigueur)
export const mercurialeVersions = pgTable('mercuriale_versions', {
  id: serial('id').primaryKey(),
  epicentre: varchar('epicentre', { length: 50 }).notNull(),
  annee: integer('annee').notNull(),
  nomFichier: varchar('nom_fichier', { length: 255 }).notNull(),
  importeLe: timestamp('importe_le').notNull().defaultNow(),
  nombreArticles: integer('nombre_articles').notNull().default(0),
  // Fichier d'origine conservé (data/mercuriales), téléchargeable depuis l'historique
  fichier: varchar('fichier', { length: 120 }),
});

// Historique des fichiers : tous les DAO importés (fichier conservé), rattachés au marché créé le cas échéant
export const daosImportes = pgTable('daos_importes', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  nomOrigine: varchar('nom_origine', { length: 150 }).notNull(),
  fichier: varchar('fichier', { length: 100 }).notNull().unique(),
  importeLe: timestamp('importe_le').notNull().defaultNow(),
  numeroDao: varchar('numero_dao', { length: 100 }),
  marcheId: integer('marche_id').references(() => marches.id, { onDelete: 'set null' }),
});

// Marchés (DAO) suivis
export const marches = pgTable('marches', {
  id: serial('id').primaryKey(),
  // Partie 8 · Entreprise qui soumissionne (dont les pièces SECOP sont vérifiées)
  entrepriseId: integer('entreprise_id').references(() => entreprises.id),
  numeroDao: varchar('numero_dao', { length: 100 }).notNull(),
  autoriteContractante: varchar('autorite_contractante', { length: 255 }).notNull(),
  objetMarche: text('objet_marche').notNull(),
  epicentreExecution: varchar('epicentre_execution', { length: 50 }).notNull(),
  dateLimiteDepot: timestamp('date_limite_depot'),
  montantCautionExige: numeric('montant_caution_exige', { precision: 15, scale: 2 }).notNull(),
  statutSoumission: varchar('statut_soumission', { length: 20 }).default('BROUILLON'),
  // Partie 5 du manuel · « À l'attention de » : Personne Responsable des Marchés (facultatif)
  nomPrm: varchar('nom_prm', { length: 255 }),
  // Partie 6 · Prix libres (sans contrôle mercuriale), enveloppe prévisionnelle, lot et financement du DAO
  utiliserMercuriale: boolean('utiliser_mercuriale').notNull().default(true),
  montantPrevisionnelHt: numeric('montant_previsionnel_ht', { precision: 15, scale: 2 }),
  lot: varchar('lot', { length: 255 }),
  sourceFinancement: varchar('source_financement', { length: 255 }),
  // Partie 6 · Coefficients de l'offre anormalement basse / élevée (0,85 et 1,15 par défaut, à vérifier dans les DPAO)
  coefOabBas: numeric('coef_oab_bas', { precision: 4, scale: 3 }).notNull().default('0.85'),
  coefOabHaut: numeric('coef_oab_haut', { precision: 4, scale: 3 }).notNull().default('1.15'),
  // Partie 10 · Matériel exigé par le DAO (JSON : [{ designation, quantite }]), repris à l'import
  materielExige: text('materiel_exige').notNull().default('[]'),
  // Planning · Délai d'exécution du marché (jours), repris du DAO ou saisi
  delaiExecutionJours: integer('delai_execution_jours'),
  // Projet · type de procédure et nature du marché
  typeProcedure: varchar('type_procedure', { length: 10 }),
  // Planning · date de démarrage AAAA-MM-JJ (fin = démarrage + délai)
  dateDemarrage: varchar('date_demarrage', { length: 10 }),
  // Lettre de soumission conforme au DAO : modèle tel quel et saisie des champs entre crochets (JSON)
  modeleLettre: text('modele_lettre'),
  // Dossier · version de mercuriale qui a servi de guide aux prix (null : en vigueur de l'épicentre)
  mercurialeVersionId: integer('mercuriale_version_id'),
  // Lot 4 · État de validation : MONTAGE, EN_VALIDATION (niveau en cours), VALIDE
  etatValidation: varchar('etat_validation', { length: 14 }).notNull().default('MONTAGE'),
  niveauValidation: integer('niveau_validation').notNull().default(0),
  lettreSaisie: text('lettre_saisie'),
  // Conformité au DAO : modèle de CV, CV renseignés par expert (JSON), ordre des pièces de l'offre (JSON)
  modeleCv: text('modele_cv'),
  cvSaisies: text('cv_saisies'),
  ordreDao: text('ordre_dao'),
  profilDao: text('profil_dao'),
  formulairesSaisies: text('formulaires_saisies'),
  procedureAutre: varchar('procedure_autre', { length: 100 }),
  natureMarche: varchar('nature_marche', { length: 20 }),
  // Archives · DAO d'origine (fichier conservé dans data/fichiers) et son nom
  daoFichier: varchar('dao_fichier', { length: 100 }),
  daoNomOrigine: varchar('dao_nom_origine', { length: 150 }),
});

// Lignes du bordereau des prix de l'offre financière
export const lignesOffreFinanciere = pgTable('lignes_offre_financiere', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().references(() => marches.id),
  numItem: varchar('num_item', { length: 10 }).notNull(),
  designationDao: text('designation_dao').notNull(),
  quantite: numeric('quantite', { precision: 14, scale: 3 }).notNull(),
  // Partie 6 · Unité reprise du DAO (lignes hors mercuriale ou prix libres)
  uniteDao: varchar('unite_dao', { length: 30 }),
  // Étape 2 · Chapitre et sous-chapitre du DQE (sous-totaux)
  chapitre: varchar('chapitre', { length: 255 }),
  sousChapitre: varchar('sous_chapitre', { length: 255 }),
  prixUnitaireProposeHt: numeric('prix_unitaire_propose_ht', { precision: 15, scale: 2 }).notNull(),
  mercurialeArticleId: integer('mercuriale_article_id').references(() => mercurialePrix.id),
  alerteMercuriale: varchar('alerte_mercuriale', { length: 20 }).default('CONFORME'),
});

// Partie 8 · Groupement d'entreprises (un groupement par marché)
export const groupements = pgTable('groupements', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().unique().references(() => marches.id),
  mandataireId: integer('mandataire_id').notNull().references(() => entreprises.id),
  type: varchar('type', { length: 20 }).notNull(), // SOLIDAIRE | CONJOINT
  createdAt: timestamp('created_at').defaultNow(),
});

export const groupementMembres = pgTable('groupement_membres', {
  id: serial('id').primaryKey(),
  groupementId: integer('groupement_id').notNull().references(() => groupements.id, { onDelete: 'cascade' }),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  partTravaux: numeric('part_travaux', { precision: 5, scale: 2 }).notNull(),
  // Partie 8.3 · Capacités déclarées par le membre pour ce groupement
  chiffreAffairesMoyen: numeric('chiffre_affaires_moyen', { precision: 15, scale: 2 }).notNull().default('0'),
  materielCles: integer('materiel_cles').notNull().default(0),
  experiencesSimilaires: integer('experiences_similaires').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

// Partie 22 · Utilisateurs (authentification, un utilisateur appartient à une entreprise)
export const utilisateurs = pgTable('utilisateurs', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  motDePasseHache: varchar('mot_de_passe_hache', { length: 255 }).notNull(),
  nom: varchar('nom', { length: 255 }),
  role: varchar('role', { length: 20 }).notNull().default('SOUMISSIONNAIRE'), // ADMIN | SOUMISSIONNAIRE
  entrepriseId: integer('entreprise_id').references(() => entreprises.id),
  // Partie 26 · Compte créé avec un mot de passe par défaut : changement exigé
  doitChangerMotDePasse: boolean('doit_changer_mdp').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

// Partie 5 · Journal des lettres de soumission générées (une ligne par téléchargement)
export const lettresGenerees = pgTable('lettres_generees', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().references(() => marches.id),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  validiteJours: integer('validite_jours').notNull(),
  lieu: varchar('lieu', { length: 80 }).notNull(),
  signataireNom: varchar('signataire_nom', { length: 100 }),
  qualiteSignataire: varchar('qualite_signataire', { length: 100 }),
  financementExterieur: boolean('financement_exterieur').notNull().default(false),
  totalTTC: numeric('total_ttc', { precision: 15, scale: 2 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Partie 10 · Page de garde personnalisée d'un marché
export const pagesDeGarde = pgTable('pages_de_garde', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().unique().references(() => marches.id),
  titre: varchar('titre', { length: 200 }).notNull(),
  sousTitre: varchar('sous_titre', { length: 600 }).notNull().default(''),
  avecLogo: boolean('avec_logo').notNull().default(true),
});

// Partie 6 · Experts proposés (CV) ; diplômes et expériences en JSON
export const experts = pgTable('experts', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  nomComplet: varchar('nom_complet', { length: 150 }).notNull(),
  postePropose: varchar('poste_propose', { length: 150 }).notNull(),
  dateNaissance: varchar('date_naissance', { length: 10 }),
  nationalite: varchar('nationalite', { length: 60 }),
  telephone: varchar('telephone', { length: 50 }),
  email: varchar('email', { length: 100 }),
  anneesExperience: integer('annees_experience').notNull().default(0),
  langues: varchar('langues', { length: 200 }),
  diplomes: text('diplomes').notNull().default('[]'),
  experiences: text('experiences').notNull().default('[]'),
  referencesTexte: text('references_texte').notNull().default(''),
  // Partie 9 · Diplôme en fin de CV, avertissement d'année ignoré, fichiers joints (CV et diplôme d'origine)
  inclureDiplome: boolean('inclure_diplome').notNull().default(false),
  ignorerAlertes: boolean('ignorer_alertes').notNull().default(false),
  fichierCv: varchar('fichier_cv', { length: 100 }),
  fichierDiplome: varchar('fichier_diplome', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow(),
});

// Partie 8 · Marchés similaires déjà exécutés (références de l'entreprise)
export const marchesSimilaires = pgTable('marches_similaires', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  reference: varchar('reference', { length: 150 }).notNull(),
  objet: text('objet').notNull(),
  montant: numeric('montant', { precision: 15, scale: 2 }).notNull(),
  annee: integer('annee').notNull(),
  client: varchar('client', { length: 255 }).notNull(),
  // Domaine de la référence (Groupes électrogènes, Énergie solaire…), déduit de l'objet puis modifiable
  domaine: varchar('domaine', { length: 40 }),
});

// Partie 10 · Matériel de l'entreprise et justificatifs (JSON : [{ type, fichier, nomOrigine }])
export const materiels = pgTable('materiels', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  designation: varchar('designation', { length: 255 }).notNull(),
  quantite: integer('quantite').notNull().default(1),
  annee: integer('annee'),
  etat: varchar('etat', { length: 50 }).notNull().default('Bon'),
  appartenance: varchar('appartenance', { length: 30 }).notNull().default('PROPRE'),
  immatriculation: varchar('immatriculation', { length: 50 }),
  // Dossier modèle · marque, et propriétaire (signataire de l'attestation de mise à disposition)
  marque: varchar('marque', { length: 80 }),
  proprietaireNom: varchar('proprietaire_nom', { length: 150 }),
  proprietaireQualite: varchar('proprietaire_qualite', { length: 300 }),
  justificatifs: text('justificatifs').notNull().default('[]'),
});

// Étape 1 · Checklist du dossier : pièce jointe, « NÉANT » ou non exigée, par marché et par code de pièce
export const piecesDossier = pgTable('pieces_dossier', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().references(() => marches.id),
  code: varchar('code', { length: 40 }).notNull(),
  statut: varchar('statut', { length: 20 }).notNull(),
  fichier: varchar('fichier', { length: 100 }),
  nomOrigine: varchar('nom_origine', { length: 150 }),
  dateExpiration: varchar('date_expiration', { length: 10 }),
  // Lot 6 · Motif quand on passe outre une pièce incomplète
  motif: varchar('motif', { length: 300 }),
}, (t) => [uniqueIndex('pieces_dossier_marche_code').on(t.marcheId, t.code)]);

// Lot 7 · Laboratoire de prix : taux par catégorie (JSON des pourcentages) et saisies par ligne du devis
export const tauxCategories = pgTable('taux_categories', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  code: varchar('code', { length: 30 }).notNull(),
  libelle: varchar('libelle', { length: 120 }).notNull(),
  taux: text('taux').notNull(),
}, (t) => [uniqueIndex('taux_categories_entreprise_code').on(t.entrepriseId, t.code)]);
export const prixLignes = pgTable('prix_lignes', {
  ligneId: integer('ligne_id').primaryKey().references(() => lignesOffreFinanciere.id, { onDelete: 'cascade' }),
  marcheId: integer('marche_id').notNull().references(() => marches.id, { onDelete: 'cascade' }),
  categorie: varchar('categorie', { length: 30 }).notNull(),
  prixAchat: numeric('prix_achat', { precision: 15, scale: 2 }).notNull(),
  autresFrais: numeric('autres_frais', { precision: 15, scale: 2 }).notNull().default('0'),
  margePct: numeric('marge_pct', { precision: 7, scale: 2 }).notNull(),
  prixRetenu: numeric('prix_retenu', { precision: 15, scale: 2 }),
});

// Lot 4 · Circuit de validation (par entreprise) et historique des décisions (par marché)
export const circuitsValidation = pgTable('circuits_validation', {
  entrepriseId: integer('entreprise_id').primaryKey().references(() => entreprises.id),
  niveaux: integer('niveaux').notNull().default(0),
});
export const validateurs = pgTable('validateurs', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  niveau: integer('niveau').notNull(),
  utilisateurId: integer('utilisateur_id').notNull().references(() => utilisateurs.id, { onDelete: 'cascade' }),
}, (t) => [uniqueIndex('validateurs_entreprise_niveau_utilisateur').on(t.entrepriseId, t.niveau, t.utilisateurId)]);
export const validations = pgTable('validations', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().references(() => marches.id, { onDelete: 'cascade' }),
  niveau: integer('niveau').notNull(),
  utilisateurId: integer('utilisateur_id').references(() => utilisateurs.id, { onDelete: 'set null' }),
  /** SOUMIS (monteur), VALIDE (validateur du niveau), RENVOYE (retour au montage avec commentaire) */
  decision: varchar('decision', { length: 12 }).notNull(),
  commentaire: varchar('commentaire', { length: 1000 }),
  creeLe: timestamp('cree_le').notNull().defaultNow(),
});

// Lot 6 · Fiches techniques : une fiche par fourniture du marché
export const fichesTechniques = pgTable('fiches_techniques', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().references(() => marches.id, { onDelete: 'cascade' }),
  designation: varchar('designation', { length: 255 }).notNull(),
  fichier: varchar('fichier', { length: 100 }),
  nomOrigine: varchar('nom_origine', { length: 150 }),
});

// Lot 6 · Personnel exigé par le DAO : postes et expert affecté
export const personnelExige = pgTable('personnel_exige', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().references(() => marches.id, { onDelete: 'cascade' }),
  poste: varchar('poste', { length: 150 }).notNull(),
  qualification: varchar('qualification', { length: 255 }),
  expertId: integer('expert_id').references(() => experts.id, { onDelete: 'set null' }),
});

// Archives · Dossier monté enregistré (une version figée par enregistrement : ZIP complet)
export const archivesDossiers = pgTable('archives_dossiers', {
  id: serial('id').primaryKey(),
  marcheId: integer('marche_id').notNull().references(() => marches.id),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  version: integer('version').notNull(),
  libelle: varchar('libelle', { length: 200 }).notNull().default(''),
  fichier: varchar('fichier', { length: 150 }).notNull(),
  taille: integer('taille').notNull(),
  completude: integer('completude').notNull(),
  totalTtc: numeric('total_ttc', { precision: 15, scale: 2 }),
  creeLe: timestamp('cree_le').notNull().defaultNow(),
});

// Types inférés (lecture / insertion)
export type Entreprise = typeof entreprises.$inferSelect;
export type NouvelleEntreprise = typeof entreprises.$inferInsert;
export type PieceSecop = typeof piecesSecop.$inferSelect;
export type NouvellePieceSecop = typeof piecesSecop.$inferInsert;
export type MercurialePrix = typeof mercurialePrix.$inferSelect;
export type NouveauMercurialePrix = typeof mercurialePrix.$inferInsert;
export type Marche = typeof marches.$inferSelect;
export type NouveauMarche = typeof marches.$inferInsert;
export type LigneOffreFinanciere = typeof lignesOffreFinanciere.$inferSelect;
export type NouvelleLigneOffreFinanciere = typeof lignesOffreFinanciere.$inferInsert;
export type Utilisateur = typeof utilisateurs.$inferSelect;
export type NouvelUtilisateur = typeof utilisateurs.$inferInsert;

// Bibliothèque des modèles de DAO : signature (formulaires de la Section III) de chaque DAO lu, pour signaler les différences
export const modelesDao = pgTable('modeles_dao', {
  id: serial('id').primaryKey(),
  entrepriseId: integer('entreprise_id').notNull().references(() => entreprises.id),
  marcheId: integer('marche_id').references(() => marches.id, { onDelete: 'set null' }),
  autorite: varchar('autorite', { length: 255 }).notNull(),
  numeroDao: varchar('numero_dao', { length: 100 }),
  signature: text('signature').notNull(),
  creeLe: timestamp('cree_le').notNull().defaultNow(),
});
