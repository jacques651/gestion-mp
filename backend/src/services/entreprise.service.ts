// Partie 5 du manuel · Fiche entreprise (papier en-tête, garant de la caution, signataire)
import { and, eq, ne } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { entreprises } from '@backend/db/schema';
import type { EntrepriseDetail } from '@domain/entities';
import { cheminLogo } from '@backend/services/logo.service';

const colonnes = {
  id: entreprises.id, raisonSociale: entreprises.raisonSociale, ifu: entreprises.ifu, rccm: entreprises.rccm,
  regimeImposition: entreprises.regimeImposition, statutJeunePme: entreprises.statutJeunePme,
  adresse: entreprises.adresse, telephone: entreprises.telephone, email: entreprises.email,
  banqueCaution: entreprises.banqueCaution, qualiteSignataire: entreprises.qualiteSignataire,
  enteteTexte: entreprises.enteteTexte,
  anneeEnregistrement: entreprises.anneeEnregistrement, categorie: entreprises.categorie, promoteurNom: entreprises.promoteurNom,
  promoteurSexe: entreprises.promoteurSexe, signataireNom: entreprises.signataireNom, comptesBancaires: entreprises.comptesBancaires,
  mandataireNom: entreprises.mandataireNom, mandataireQualite: entreprises.mandataireQualite,
  formeJuridique: entreprises.formeJuridique,
  capitalSocial: entreprises.capitalSocial,
  numeroCnss: entreprises.numeroCnss,
  telephone2: entreprises.telephone2,
  siteWeb: entreprises.siteWeb,
  boitePostale: entreprises.boitePostale,
  domainesActivite: entreprises.domainesActivite,
};

export async function getEntreprise(id: number): Promise<EntrepriseDetail | null> {
  const [e] = await db.select(colonnes).from(entreprises).where(eq(entreprises.id, id));
  return e ? { ...e, aUnLogo: cheminLogo(id) !== null } : null;
}

/** Champs modifiables. Partie 5 · l'IFU est modifiable, mais il doit rester unique entre les entreprises. */
export type MiseAJourEntreprise = Partial<Omit<EntrepriseDetail, 'id' | 'aUnLogo'>>;

/** IFU déjà attribué à une autre entreprise. */
export class ErreurIfuDejaUtilise extends Error {
  constructor() { super('Cet IFU est déjà utilisé par une autre entreprise. Vérifiez le numéro saisi.'); }
}

const LIMITES: Record<string, number> = {
  raisonSociale: 255, ifu: 50, rccm: 50, adresse: 255, telephone: 50, email: 100, banqueCaution: 100, qualiteSignataire: 100, enteteTexte: 400,
  categorie: 60, promoteurNom: 150, promoteurSexe: 10, signataireNom: 150, comptesBancaires: 400, mandataireNom: 150, mandataireQualite: 100,
  formeJuridique: 60, capitalSocial: 60, numeroCnss: 50, telephone2: 50, siteWeb: 150, boitePostale: 100, domainesActivite: 400,
};

export function validerMiseAJour(d: MiseAJourEntreprise): string[] {
  const p: string[] = [];
  for (const [k, max] of Object.entries(LIMITES)) {
    const v = (d as Record<string, unknown>)[k];
    if (v !== undefined && v !== null && (typeof v !== 'string' || v.length > max)) p.push(`${k} (${max} caractères maximum)`);
  }
  if (d.raisonSociale !== undefined && !String(d.raisonSociale).trim()) p.push('raison sociale obligatoire');
  if (d.ifu !== undefined && !String(d.ifu).trim()) p.push('IFU obligatoire');
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) p.push('email invalide');
  // Étape 3 · Année d'enregistrement plausible
  if (d.anneeEnregistrement !== undefined && d.anneeEnregistrement !== null && (!Number.isInteger(d.anneeEnregistrement) || d.anneeEnregistrement < 1900 || d.anneeEnregistrement > new Date().getFullYear())) p.push('année d’enregistrement invalide');
  if (d.regimeImposition !== undefined && d.regimeImposition !== 'RNI' && d.regimeImposition !== 'CSI') p.push('régime RNI ou CSI');
  return p;
}

export async function majEntreprise(id: number, d: MiseAJourEntreprise): Promise<EntrepriseDetail | null> {
  const texte = (v: unknown) => (typeof v === 'string' ? v.trim() || null : undefined);
  const valeurs = {
    raisonSociale: typeof d.raisonSociale === 'string' ? d.raisonSociale.trim() : undefined,
    ifu: typeof d.ifu === 'string' ? d.ifu.trim().toUpperCase() : undefined,
    rccm: texte(d.rccm), adresse: texte(d.adresse), telephone: texte(d.telephone), email: texte(d.email),
    banqueCaution: texte(d.banqueCaution), qualiteSignataire: texte(d.qualiteSignataire), enteteTexte: texte(d.enteteTexte),
    categorie: texte(d.categorie), promoteurNom: texte(d.promoteurNom), promoteurSexe: texte(d.promoteurSexe),
    signataireNom: texte(d.signataireNom), comptesBancaires: texte(d.comptesBancaires),
    mandataireNom: texte(d.mandataireNom), mandataireQualite: texte(d.mandataireQualite),
    formeJuridique: texte(d.formeJuridique), capitalSocial: texte(d.capitalSocial), numeroCnss: texte(d.numeroCnss), telephone2: texte(d.telephone2), siteWeb: texte(d.siteWeb), boitePostale: texte(d.boitePostale), domainesActivite: texte(d.domainesActivite),
    anneeEnregistrement: d.anneeEnregistrement === null ? null : typeof d.anneeEnregistrement === 'number' ? d.anneeEnregistrement : undefined,
    regimeImposition: d.regimeImposition, statutJeunePme: typeof d.statutJeunePme === 'boolean' ? d.statutJeunePme : undefined,
  };
  // Seules les clés réellement fournies sont modifiées
  const definies = Object.fromEntries(Object.entries(valeurs).filter(([, v]) => v !== undefined));
  // IFU unique : vérifié avant l'écriture (message clair), et filet de sécurité sur la contrainte de la base
  if (definies.ifu) {
    const [autre] = await db.select({ id: entreprises.id }).from(entreprises).where(and(eq(entreprises.ifu, definies.ifu as string), ne(entreprises.id, id)));
    if (autre) throw new ErreurIfuDejaUtilise();
  }
  try {
    if (Object.keys(definies).length) await db.update(entreprises).set(definies).where(eq(entreprises.id, id));
  } catch (e) {
    if ((e as { cause?: { code?: string } }).cause?.code === '23505' || (e as { code?: string }).code === '23505') throw new ErreurIfuDejaUtilise();
    throw e;
  }
  return getEntreprise(id);
}
