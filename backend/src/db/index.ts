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
export const client = new PGlite(cheminBase);
export const db = drizzle(client, { schema });

/** Crée les tables si absentes (SQL aligné sur schema.ts). */
export async function initDB(): Promise<void> {
  await client.exec(`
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
    CREATE UNIQUE INDEX IF NOT EXISTS mercuriale_article_epicentre_annee_uq
      ON mercuriale_prix (code_article, epicentre, annee_version);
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
    ALTER TABLE lignes_offre_financiere ALTER COLUMN quantite TYPE NUMERIC(14,3);
  `);
}
