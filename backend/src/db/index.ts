// Partie 15.1 · Connexion PGlite (fichier local, hors-ligne) + création des tables
import path from 'node:path';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '@backend/db/schema';

// `npm run dev -w backend` s'exécute dans backend/ : on remonte alors à la racine du projet.
// DATA_DIR permet de forcer le dossier (ex. /app/data dans Docker).
// Partie 21.2 · Exécutable GestionMP.exe : l'intérieur du .exe est en lecture seule, la base va dans data/ À CÔTÉ du .exe.
const cwd = process.cwd();
const dansExecutable = !!(process as { pkg?: unknown }).pkg;
const racine = dansExecutable ? path.dirname(process.execPath) : path.basename(cwd) === 'backend' ? path.resolve(cwd, '..') : cwd;
export const dossierData = process.env.DATA_DIR ?? path.resolve(racine, 'data');
fs.mkdirSync(dossierData, { recursive: true });

export const cheminBase = path.resolve(dossierData, 'marches-publics.db');
export const fichierVerrouBase = path.join(dossierData, 'serveur.lock');

/**
 * Partie 21.3 · GestionMP.exe : verrou pris AVANT d'ouvrir la base.
 * PGlite ne supporte qu'un seul processus par dossier de données : deux exécutables lancés coup sur coup
 * (double-clic répété) ouvraient la même base en même temps et créaient les tables deux fois
 * (« duplicate key … pg_type_typname_nsp_index »). Création atomique du fichier (« wx ») :
 * vrai si une autre instance VIVANTE tient déjà la base (celle-ci ne doit alors pas l'ouvrir).
 */
export function prendreVerrouDemarrage(fichier = fichierVerrouBase): boolean {
  const contenu = JSON.stringify({ pid: process.pid, depuis: new Date().toISOString() });
  try {
    fs.writeFileSync(fichier, contenu, { flag: 'wx' });
    return false;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') return false;
  }
  try {
    const { pid } = JSON.parse(fs.readFileSync(fichier, 'utf8')) as { pid?: number };
    if (pid && pid !== process.pid) { process.kill(pid, 0); return true; } // lève une erreur si le processus est mort
  } catch { /* verrou illisible ou processus terminé : verrou périmé */ }
  fs.writeFileSync(fichier, contenu);
  return false;
}

/** Vrai dans un second exécutable lancé pendant que le premier tourne : la base n'est PAS ouverte. */
export const instanceDejaOuverte = dansExecutable ? prendreVerrouDemarrage() : false;
// Second exécutable : base en mémoire, jamais le fichier (il rouvre seulement le navigateur puis s'arrête)
export const client = instanceDejaOuverte ? new PGlite() : new PGlite(cheminBase);
export const db = drizzle(client, { schema });

/** Tables créées par initDB, dans l'ordre du script (repérées dans le SQL lui-même). */
const tablesDuSchema = (sql: string) => [...sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1]);

/**
 * Partie 21.3 · Réparation d'une base interrompue en pleine création de table (arrêt brutal, double lancement) :
 * le type composite de la table (et son tableau « _table ») existe sans la table, et CREATE TABLE IF NOT EXISTS échoue.
 * On ne retire que ces restes ORPHELINS (table absente) : aucune donnée existante n'est touchée.
 */
export async function reparerTypesOrphelins(tables: string[]): Promise<string[]> {
  if (!tables.length) return [];
  const noms = tables.flatMap((t) => [t, `_${t}`]);
  const r = await client.query<{ typname: string }>(
    `DELETE FROM pg_type t WHERE t.typnamespace = 'public'::regnamespace AND t.typname = ANY($1)
       AND to_regclass('public.' || ltrim(t.typname, '_')) IS NULL RETURNING t.typname`, [noms]);
  return r.rows.map((x) => x.typname);
}

// Une seule création du schéma par processus, même si initDB est appelée plusieurs fois en parallèle
let initialisation: Promise<void> | null = null;

/** Crée les tables si absentes (SQL aligné sur schema.ts). Exécutée une seule fois par processus. */
export function initDB(): Promise<void> {
  initialisation ??= creerSchema().catch((e) => { initialisation = null; throw e; });
  return initialisation;
}

/** Catalogues système dont les index peuvent rester incohérents après un arrêt brutal. */
const CATALOGUES = ['pg_class', 'pg_type', 'pg_attribute', 'pg_attrdef', 'pg_constraint', 'pg_depend', 'pg_index', 'pg_sequence', 'pg_namespace'];

/**
 * Partie 21.3 · Base arrêtée brutalement (fenêtre fermée, coupure, double lancement) : un index du catalogue
 * (pg_type_typname_nsp_index) peut garder une entrée sans ligne correspondante. CREATE TABLE IF NOT EXISTS échoue
 * alors avec « duplicate key … pg_type_typname_nsp_index » alors que la table n'existe pas. Reconstruire ces index
 * (REINDEX) corrige la base sans toucher aux données. Une copie du dossier de la base est faite avant.
 */
export async function reparerCatalogue(): Promise<string | null> {
  let copie: string | null = null;
  try {
    copie = path.join(dossierData, 'sauvegardes', `avant-reparation-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    fs.mkdirSync(path.dirname(copie), { recursive: true });
    fs.cpSync(cheminBase, copie, { recursive: true });
  } catch { copie = null; /* copie impossible (disque plein…) : la réparation reste sans risque pour les données */ }
  for (const t of CATALOGUES) await client.exec(`REINDEX TABLE pg_catalog.${t}`);
  return copie;
}

const estDoublonCatalogue = (e: unknown) => (e as { code?: string }).code === '23505' || /already exists/i.test((e as Error).message);

/** Tables du schéma absentes de la base (nouvelle installation, mise à jour, ou création interrompue). */
export async function tablesManquantes(tables: string[]): Promise<string[]> {
  // Lecture directe de pg_class, sans to_regclass : une recherche par nom avant la réparation mettrait en cache
  // l'entrée fantôme et ferait encore échouer la création (« type … already exists »)
  const r = await client.query<{ relname: string }>(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'`);
  const presentes = new Set(r.rows.map((x) => x.relname));
  return tables.filter((t) => !presentes.has(t));
}

async function creerSchema(): Promise<void> {
  const tables = tablesDuSchema(SCHEMA_SQL);
  try { await reparerTypesOrphelins(tables); } catch { /* catalogue non modifiable : on tente quand même */ }
  // Partie 21.3 · Des tables sont à créer : on reconstruit d'abord les index du catalogue. Après un arrêt brutal,
  // pg_type_typname_nsp_index peut garder une entrée fantôme (« duplicate key » sur une table absente) ; la réparation
  // doit précéder la création (après un échec, la même session ne se répare plus). Rien n'est fait si tout existe.
  let copie: string | null = null;
  try { if ((await tablesManquantes(tables)).length) copie = await reparerCatalogue(); } catch { /* on tente quand même */ }
  try {
    await client.exec(SCHEMA_SQL);
  } catch (e) {
    if (estDoublonCatalogue(e)) {
      throw new Error(`Base de données endommagée (${(e as Error).message}). Fermez toutes les fenêtres GESTION_MP, `
        + `puis relancez. Si l’erreur persiste, restaurez la dernière sauvegarde du dossier data${copie ? ` (copie faite : ${copie})` : ''}.`);
    }
    throw e;
  }
}

const SCHEMA_SQL = `
    CREATE TABLE IF NOT EXISTS entreprises (
      id SERIAL PRIMARY KEY,
      raison_sociale VARCHAR(255) NOT NULL,
      ifu VARCHAR(50) NOT NULL UNIQUE,
      rccm VARCHAR(50),
      regime_imposition VARCHAR(10) NOT NULL DEFAULT 'RNI',
      statut_jeune_pme BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pieces_secop (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      type_piece VARCHAR(50) NOT NULL,
      numero_attestation VARCHAR(100),
      date_delivrance DATE,
      date_expiration DATE NOT NULL,
      fichier_pdf_path VARCHAR(255),
      statut_validite VARCHAR(20) DEFAULT 'VALIDE'
    );
    CREATE TABLE IF NOT EXISTS mercuriale_prix (
      id SERIAL PRIMARY KEY,
      code_article VARCHAR(50) NOT NULL,
      designation TEXT NOT NULL,
      unite VARCHAR(50) NOT NULL,
      epicentre VARCHAR(50) NOT NULL,
      annee_version INTEGER NOT NULL,
      prix_minimum NUMERIC(15,2) NOT NULL,
      prix_moyen NUMERIC(15,2) NOT NULL,
      prix_maximum NUMERIC(15,2) NOT NULL
    );
    -- Historique des mercuriales : chaque import crée une version (rien n'est écrasé) ;
    -- la version en vigueur d'un épicentre est la plus récente (année, puis date d'import)
    CREATE TABLE IF NOT EXISTS mercuriale_versions (
      id SERIAL PRIMARY KEY,
      epicentre VARCHAR(50) NOT NULL,
      annee INTEGER NOT NULL,
      nom_fichier VARCHAR(255) NOT NULL,
      importe_le TIMESTAMP NOT NULL DEFAULT NOW(),
      nombre_articles INTEGER NOT NULL DEFAULT 0
    );
    ALTER TABLE mercuriale_prix ADD COLUMN IF NOT EXISTS version_id INTEGER REFERENCES mercuriale_versions(id);
    -- Historique des fichiers : fichier d'origine de chaque version de mercuriale (téléchargeable)
    ALTER TABLE mercuriale_versions ADD COLUMN IF NOT EXISTS fichier VARCHAR(120);
    -- Migration des mercuriales enregistrées avant l'historique : une version par épicentre et année
    INSERT INTO mercuriale_versions (epicentre, annee, nom_fichier, nombre_articles)
      SELECT epicentre, annee_version, 'Mercuriale importée avant l’historique', count(*) FROM mercuriale_prix WHERE version_id IS NULL GROUP BY epicentre, annee_version;
    UPDATE mercuriale_prix p SET version_id = (SELECT max(v.id) FROM mercuriale_versions v WHERE v.epicentre = p.epicentre AND v.annee = p.annee_version)
      WHERE p.version_id IS NULL;
    DROP INDEX IF EXISTS mercuriale_article_epicentre_annee_uq;
    CREATE UNIQUE INDEX IF NOT EXISTS mercuriale_article_version_uq ON mercuriale_prix (code_article, version_id);
    CREATE TABLE IF NOT EXISTS marches (
      id SERIAL PRIMARY KEY,
      numero_dao VARCHAR(100) NOT NULL,
      autorite_contractante VARCHAR(255) NOT NULL,
      objet_marche TEXT NOT NULL,
      epicentre_execution VARCHAR(50) NOT NULL,
      date_limite_depot TIMESTAMP NOT NULL,
      montant_caution_exige NUMERIC(15,2) NOT NULL,
      statut_soumission VARCHAR(20) DEFAULT 'BROUILLON'
    );
    -- Partie 22 : utilisateurs
    CREATE TABLE IF NOT EXISTS utilisateurs (
      id SERIAL PRIMARY KEY,
      email VARCHAR(255) NOT NULL UNIQUE,
      mot_de_passe_hache VARCHAR(255) NOT NULL,
      nom VARCHAR(255),
      role VARCHAR(20) NOT NULL DEFAULT 'SOUMISSIONNAIRE',
      entreprise_id INTEGER REFERENCES entreprises(id),
      created_at TIMESTAMP DEFAULT NOW()
    );
    -- Partie 8 : ajout du lien entreprise sur les bases existantes
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS entreprise_id INTEGER REFERENCES entreprises(id);
    -- Partie 5 du manuel : en-tête de la lettre, garant de la caution, signataire, PRM
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS adresse VARCHAR(255);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS telephone VARCHAR(50);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS email VARCHAR(100);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS banque_caution VARCHAR(100);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS qualite_signataire VARCHAR(100);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS nom_prm VARCHAR(255);
    -- Date limite de dépôt facultative (souvent inconnue à l'import du DAO)
    ALTER TABLE marches ALTER COLUMN date_limite_depot DROP NOT NULL;
    -- Partie 8 : groupements d'entreprises
    CREATE TABLE IF NOT EXISTS groupements (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL UNIQUE REFERENCES marches(id),
      mandataire_id INTEGER NOT NULL REFERENCES entreprises(id),
      type VARCHAR(20) NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS groupement_membres (
      id SERIAL PRIMARY KEY,
      groupement_id INTEGER NOT NULL REFERENCES groupements(id) ON DELETE CASCADE,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      part_travaux NUMERIC(5,2) NOT NULL,
      chiffre_affaires_moyen NUMERIC(15,2) NOT NULL DEFAULT 0,
      materiel_cles INTEGER NOT NULL DEFAULT 0,
      experiences_similaires INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    );
    -- Partie 5 : journal des lettres de soumission générées (paramètres pour les retélécharger)
    CREATE TABLE IF NOT EXISTS lettres_generees (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL REFERENCES marches(id),
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      validite_jours INTEGER NOT NULL,
      lieu VARCHAR(80) NOT NULL,
      signataire_nom VARCHAR(100),
      qualite_signataire VARCHAR(100),
      financement_exterieur BOOLEAN NOT NULL DEFAULT FALSE,
      total_ttc NUMERIC(15,2) NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
    -- Partie 10 : page de garde personnalisée (une par marché)
    CREATE TABLE IF NOT EXISTS pages_de_garde (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL UNIQUE REFERENCES marches(id),
      titre VARCHAR(200) NOT NULL,
      sous_titre VARCHAR(600) NOT NULL DEFAULT '',
      avec_logo BOOLEAN NOT NULL DEFAULT TRUE
    );
    -- Partie 6 : experts proposés (CV), par entreprise
    CREATE TABLE IF NOT EXISTS experts (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      nom_complet VARCHAR(150) NOT NULL,
      poste_propose VARCHAR(150) NOT NULL,
      date_naissance VARCHAR(10),
      nationalite VARCHAR(60),
      telephone VARCHAR(50),
      email VARCHAR(100),
      annees_experience INTEGER NOT NULL DEFAULT 0,
      langues VARCHAR(200),
      diplomes TEXT NOT NULL DEFAULT '[]',
      experiences TEXT NOT NULL DEFAULT '[]',
      references_texte TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT NOW()
    );
    -- Partie 26 : mot de passe par défaut à changer
    ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS doit_changer_mdp BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE IF NOT EXISTS lignes_offre_financiere (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL REFERENCES marches(id),
      num_item VARCHAR(10) NOT NULL,
      designation_dao TEXT NOT NULL,
      quantite NUMERIC(12,2) NOT NULL,
      prix_unitaire_propose_ht NUMERIC(15,2) NOT NULL,
      mercuriale_article_id INTEGER REFERENCES mercuriale_prix(id),
      alerte_mercuriale VARCHAR(20) DEFAULT 'CONFORME'
    );
    -- Partie 6 : prix libres, enveloppe prévisionnelle, lot, financement, coefficients OAB, unité et quantités à 3 décimales
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS utiliser_mercuriale BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS montant_previsionnel_ht NUMERIC(15,2);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS lot VARCHAR(255);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS source_financement VARCHAR(255);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS coef_oab_bas NUMERIC(4,3) NOT NULL DEFAULT 0.85;
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS coef_oab_haut NUMERIC(4,3) NOT NULL DEFAULT 1.15;
    ALTER TABLE lignes_offre_financiere ADD COLUMN IF NOT EXISTS unite_dao VARCHAR(30);
    ALTER TABLE lignes_offre_financiere ADD COLUMN IF NOT EXISTS chapitre VARCHAR(255);
    ALTER TABLE lignes_offre_financiere ADD COLUMN IF NOT EXISTS sous_chapitre VARCHAR(255);
    ALTER TABLE lignes_offre_financiere ALTER COLUMN quantite TYPE NUMERIC(14,3);
    -- Partie 4 : en-tête personnalisé ; Partie 9 : options du CV ; Partie 10 : matériel exigé par le DAO
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS entete_texte VARCHAR(400);
    -- Étape 3 : renseignements sur la société, signataire et comptes bancaires (pied de page)
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS annee_enregistrement INTEGER;
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS categorie VARCHAR(60);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS promoteur_nom VARCHAR(150);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS promoteur_sexe VARCHAR(10);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS signataire_nom VARCHAR(150);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS comptes_bancaires VARCHAR(400);
    -- Documents générés : délai d'exécution (planning) et mandataire (procuration)
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS delai_execution_jours INTEGER;
    -- Projet · type de procédure (ODS, CR, AMI, DPX, AO, AUTRE) et nature du marché
    -- Fiche entreprise complète (assistant de démarrage)
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS forme_juridique VARCHAR(60);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS capital_social VARCHAR(60);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS numero_cnss VARCHAR(50);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS telephone2 VARCHAR(50);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS site_web VARCHAR(150);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS boite_postale VARCHAR(100);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS domaines_activite VARCHAR(400);
    -- Dossier modèle · textes types (ESSS, organisation, méthode) et propriétaire du matériel loué ou mis à disposition
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS textes_types TEXT;
    -- Planning · date de démarrage (la date de fin se déduit du délai)
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS date_demarrage VARCHAR(10);
    -- Lettre de soumission conforme au DAO : modèle repris du dossier et champs renseignés (JSON)
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS modele_lettre TEXT;
    -- Dossier · mercuriale qui a servi de guide (version figée à la création, modifiable)
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS mercuriale_version_id INTEGER REFERENCES mercuriale_versions(id);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS lettre_saisie TEXT;
    -- Conformité au DAO : modèle de CV, CV renseignés par expert (JSON), ordre des pièces (JSON)
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS modele_cv TEXT;
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS cv_saisies TEXT;
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS ordre_dao TEXT;
    -- Profil du DAO (pièces, garanties, critères, formulaires), validé puis figé avec le dossier
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS profil_dao TEXT;
    -- Champs entre crochets des formulaires du DAO renseignés par l'utilisateur (JSON par formulaire)
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS formulaires_saisies TEXT;
    -- Bibliothèque des modèles de DAO rencontrés (par entreprise)
    CREATE TABLE IF NOT EXISTS modeles_dao (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      marche_id INTEGER REFERENCES marches(id) ON DELETE SET NULL,
      autorite VARCHAR(255) NOT NULL,
      numero_dao VARCHAR(100),
      signature TEXT NOT NULL,
      cree_le TIMESTAMP NOT NULL DEFAULT NOW()
    );
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS type_procedure VARCHAR(10);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS procedure_autre VARCHAR(100);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS nature_marche VARCHAR(20);
    -- Archives : DAO d'origine du marché et versions enregistrées du dossier monté
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS dao_fichier VARCHAR(100);
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS dao_nom_origine VARCHAR(150);
    CREATE TABLE IF NOT EXISTS archives_dossiers (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL REFERENCES marches(id),
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      version INTEGER NOT NULL,
      libelle VARCHAR(200) NOT NULL DEFAULT '',
      fichier VARCHAR(150) NOT NULL,
      taille INTEGER NOT NULL,
      completude INTEGER NOT NULL,
      total_ttc NUMERIC(15,2),
      cree_le TIMESTAMP NOT NULL DEFAULT NOW()
    );
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS mandataire_nom VARCHAR(150);
    ALTER TABLE entreprises ADD COLUMN IF NOT EXISTS mandataire_qualite VARCHAR(100);
    -- Inscription simplifiée : IFU facultatif (NULL autorisé plusieurs fois malgré UNIQUE en PostgreSQL)
    ALTER TABLE entreprises ALTER COLUMN ifu DROP NOT NULL;
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS materiel_exige TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE experts ADD COLUMN IF NOT EXISTS inclure_diplome BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE experts ADD COLUMN IF NOT EXISTS ignorer_alertes BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE experts ADD COLUMN IF NOT EXISTS fichier_cv VARCHAR(100);
    ALTER TABLE experts ADD COLUMN IF NOT EXISTS fichier_diplome VARCHAR(100);
    -- Partie 8 : marchés similaires ; Partie 10 : matériel de l'entreprise
    CREATE TABLE IF NOT EXISTS marches_similaires (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      reference VARCHAR(150) NOT NULL,
      objet TEXT NOT NULL,
      montant NUMERIC(15,2) NOT NULL,
      annee INTEGER NOT NULL,
      client VARCHAR(255) NOT NULL
    );
    -- Références classées par domaine (déduit de l'objet, modifiable)
    ALTER TABLE marches_similaires ADD COLUMN IF NOT EXISTS domaine VARCHAR(40);
    -- Étape 1 : checklist du dossier (pièces jointes, NÉANT, non exigées)
    CREATE TABLE IF NOT EXISTS pieces_dossier (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL REFERENCES marches(id),
      code VARCHAR(40) NOT NULL,
      statut VARCHAR(20) NOT NULL,
      fichier VARCHAR(100),
      nom_origine VARCHAR(150),
      date_expiration VARCHAR(10),
      UNIQUE (marche_id, code)
    );
    -- Lot 6 · « Passer outre » : motif de la dérogation sur une pièce incomplète
    ALTER TABLE pieces_dossier ADD COLUMN IF NOT EXISTS motif VARCHAR(300);
    -- Lot 7 · Laboratoire de prix : taux par catégorie de matériel (par entreprise) et saisies par ligne du devis
    CREATE TABLE IF NOT EXISTS taux_categories (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      code VARCHAR(30) NOT NULL,
      libelle VARCHAR(120) NOT NULL,
      taux TEXT NOT NULL,
      UNIQUE (entreprise_id, code)
    );
    CREATE TABLE IF NOT EXISTS prix_lignes (
      ligne_id INTEGER PRIMARY KEY REFERENCES lignes_offre_financiere(id) ON DELETE CASCADE,
      marche_id INTEGER NOT NULL REFERENCES marches(id) ON DELETE CASCADE,
      categorie VARCHAR(30) NOT NULL,
      prix_achat NUMERIC(15,2) NOT NULL,
      autres_frais NUMERIC(15,2) NOT NULL DEFAULT 0,
      marge_pct NUMERIC(7,2) NOT NULL,
      prix_retenu NUMERIC(15,2)
    );
    -- Historique des fichiers : tous les DAO importés, conservés même sans marché créé
    CREATE TABLE IF NOT EXISTS daos_importes (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      nom_origine VARCHAR(150) NOT NULL,
      fichier VARCHAR(100) NOT NULL UNIQUE,
      importe_le TIMESTAMP NOT NULL DEFAULT NOW(),
      numero_dao VARCHAR(100),
      marche_id INTEGER REFERENCES marches(id) ON DELETE SET NULL
    );
    -- Lot 4 · Circuit de validation : nombre de niveaux (0 : non configuré), validateurs par niveau, historique
    CREATE TABLE IF NOT EXISTS circuits_validation (
      entreprise_id INTEGER PRIMARY KEY REFERENCES entreprises(id),
      niveaux INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS validateurs (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      niveau INTEGER NOT NULL,
      utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
      UNIQUE (entreprise_id, niveau, utilisateur_id)
    );
    CREATE TABLE IF NOT EXISTS validations (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL REFERENCES marches(id) ON DELETE CASCADE,
      niveau INTEGER NOT NULL,
      utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
      decision VARCHAR(12) NOT NULL,
      commentaire VARCHAR(1000),
      cree_le TIMESTAMP NOT NULL DEFAULT NOW()
    );
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS etat_validation VARCHAR(14) NOT NULL DEFAULT 'MONTAGE';
    ALTER TABLE marches ADD COLUMN IF NOT EXISTS niveau_validation INTEGER NOT NULL DEFAULT 0;
    -- Lot 6 · Fiches techniques : une fiche par fourniture du marché
    CREATE TABLE IF NOT EXISTS fiches_techniques (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL REFERENCES marches(id) ON DELETE CASCADE,
      designation VARCHAR(255) NOT NULL,
      fichier VARCHAR(100),
      nom_origine VARCHAR(150)
    );
    -- Lot 6 · Personnel exigé par le DAO : postes et expert affecté
    CREATE TABLE IF NOT EXISTS personnel_exige (
      id SERIAL PRIMARY KEY,
      marche_id INTEGER NOT NULL REFERENCES marches(id) ON DELETE CASCADE,
      poste VARCHAR(150) NOT NULL,
      qualification VARCHAR(255),
      expert_id INTEGER REFERENCES experts(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS materiels (
      id SERIAL PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES entreprises(id),
      designation VARCHAR(255) NOT NULL,
      quantite INTEGER NOT NULL DEFAULT 1,
      annee INTEGER,
      etat VARCHAR(50) NOT NULL DEFAULT 'Bon',
      appartenance VARCHAR(30) NOT NULL DEFAULT 'PROPRE',
      immatriculation VARCHAR(50),
      justificatifs TEXT NOT NULL DEFAULT '[]'
    );
    -- Dossier modèle · marque et propriétaire du matériel loué ou mis à disposition
    ALTER TABLE materiels ADD COLUMN IF NOT EXISTS marque VARCHAR(80);
    ALTER TABLE materiels ADD COLUMN IF NOT EXISTS proprietaire_nom VARCHAR(150);
    ALTER TABLE materiels ADD COLUMN IF NOT EXISTS proprietaire_qualite VARCHAR(300);
`;
