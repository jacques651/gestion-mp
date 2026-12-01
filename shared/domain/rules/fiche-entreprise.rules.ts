// Fiche entreprise · champs attendus, regroupés par étape de l'assistant de démarrage, et taux de complétude
import type { EntrepriseDetail } from '@domain/entities';

export type ChampFiche = keyof EntrepriseDetail;
export interface EtapeFiche { code: string; titre: string; aide: string; champs: { cle: ChampFiche; libelle: string; requis: boolean; aide?: string }[] }

export const ETAPES_FICHE: EtapeFiche[] = [
  { code: 'IDENTITE', titre: 'Identité', aide: 'Les informations officielles de l’entreprise (RCCM, IFU).', champs: [
    { cle: 'raisonSociale', libelle: 'Raison sociale', requis: true },
    { cle: 'formeJuridique', libelle: 'Forme juridique', requis: true, aide: 'SARL, SA, SAS, entreprise individuelle…' },
    { cle: 'anneeEnregistrement', libelle: 'Année de création', requis: true },
    { cle: 'capitalSocial', libelle: 'Capital social (F CFA)', requis: false },
    { cle: 'ifu', libelle: 'Numéro IFU', requis: true },
    { cle: 'rccm', libelle: 'Numéro RCCM', requis: true },
    { cle: 'numeroCnss', libelle: 'Numéro employeur CNSS', requis: false },
    { cle: 'categorie', libelle: 'Catégorie / agrément', requis: false, aide: 'Agrément technique, catégorie (ex. : B2)' },
  ] },
  { code: 'COORDONNEES', titre: 'Coordonnées', aide: 'Elles figurent sur l’en-tête et le pied de page de vos documents.', champs: [
    { cle: 'adresse', libelle: 'Adresse (siège)', requis: true },
    { cle: 'boitePostale', libelle: 'Boîte postale', requis: false },
    { cle: 'telephone', libelle: 'Téléphone principal', requis: true },
    { cle: 'telephone2', libelle: 'Autre téléphone', requis: false },
    { cle: 'email', libelle: 'Email', requis: true },
    { cle: 'siteWeb', libelle: 'Site web', requis: false },
  ] },
  { code: 'DIRECTION', titre: 'Direction et signature', aide: 'La personne qui signe les offres.', champs: [
    { cle: 'promoteurNom', libelle: 'Nom du promoteur', requis: false },
    { cle: 'promoteurSexe', libelle: 'Sexe du promoteur', requis: false },
    { cle: 'signataireNom', libelle: 'Nom du signataire (gérant)', requis: true },
    { cle: 'qualiteSignataire', libelle: 'Qualité du signataire', requis: true, aide: 'Ex. : Le Gérant, La Directrice générale' },
    { cle: 'mandataireNom', libelle: 'Mandataire (s’il signe à la place du gérant)', requis: false },
    { cle: 'mandataireQualite', libelle: 'Qualité du mandataire', requis: false },
  ] },
  { code: 'BANQUE', titre: 'Banque', aide: 'Comptes repris en pied de page et banque qui émet vos cautions.', champs: [
    { cle: 'comptesBancaires', libelle: 'Comptes bancaires', requis: true, aide: 'Ex. : Coris Bank BF042 01001 012345678901 45' },
    { cle: 'banqueCaution', libelle: 'Banque des cautions', requis: false },
  ] },
  { code: 'ACTIVITE', titre: 'Domaines d’activité', aide: 'Vos métiers : ils servent à classer vos références et à proposer les bonnes.', champs: [
    { cle: 'domainesActivite', libelle: 'Domaines d’activité', requis: true },
  ] },
];

const rempli = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== '';

/** Complétude de la fiche : champs requis manquants (libellés) et pourcentage. */
export function completudeFiche(e: Partial<EntrepriseDetail> | null): { pourcentage: number; manquants: string[]; complete: boolean } {
  const requis = ETAPES_FICHE.flatMap((s) => s.champs.filter((c) => c.requis));
  const manquants = requis.filter((c) => !rempli(e?.[c.cle])).map((c) => c.libelle);
  return { pourcentage: Math.round(((requis.length - manquants.length) / requis.length) * 100), manquants, complete: manquants.length === 0 };
}
