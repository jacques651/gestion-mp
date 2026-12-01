// Textes types de l'entreprise (méthodologie ESSS, organisation des travaux, méthode de réalisation) :
// texte par défaut repris du dossier modèle, modifiable dans la fiche de l'entreprise, rendu en formulaire pour chaque marché.
import { avecArticle, lotCourt, type DonneesFormulaire, type Formulaire } from '@domain/utils/formulaires';
import { TEXTE_ESSS, TEXTE_METHODE, TEXTE_ORGANISATION } from '@domain/utils/textes-types-defaut';

export const CODES_TEXTES = ['ESSS', 'ORGANISATION', 'METHODE'] as const;
export type CodeTexte = (typeof CODES_TEXTES)[number];
export const TITRES_TEXTES: Record<CodeTexte, string> = {
  ESSS: 'MÉTHODOLOGIE ENVIRONNEMENT-SANTÉ-SÉCURITÉ SOCIALE (ESSS)', ORGANISATION: 'ORGANISATION DES TRAVAUX SUR LE SITE', METHODE: 'MÉTHODE DE RÉALISATION',
};
export const TEXTES_DEFAUT: Record<CodeTexte, string> = { ESSS: TEXTE_ESSS, ORGANISATION: TEXTE_ORGANISATION, METHODE: TEXTE_METHODE };

/** Textes enregistrés (JSON) complétés par les textes par défaut. */
export function lireTextesTypes(json: string | null | undefined): Record<CodeTexte, string> {
  let v: Partial<Record<CodeTexte, string>> = {};
  try { v = json ? JSON.parse(json) : {}; } catch { v = {}; }
  return Object.fromEntries(CODES_TEXTES.map((c) => [c, typeof v[c] === 'string' && v[c]!.trim() ? v[c]! : TEXTES_DEFAUT[c]])) as Record<CodeTexte, string>;
}

/** Formulaire d'un texte type pour le marché : {OBJET} et {CHAPITRES} remplacés, lot rappelé sous le titre. */
export function construireTexteType(code: CodeTexte, texte: string, d: DonneesFormulaire, chapitres: string[]): Formulaire {
  const objet = avecArticle(d.marche.objetMarche.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, ''));
  const lot = lotCourt(d.marche.lot);
  const paragraphes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).flatMap((l) => (l === '{CHAPITRES}'
    ? (chapitres.length ? chapitres.map((c) => `- ${c.toUpperCase()}`) : ['- [chapitres du devis quantitatif]'])
    : [l.replace(/\{OBJET\}/g, objet)]));
  return { titre: TITRES_TEXTES[code], paragraphes: [...(lot ? [`# ${lot.toUpperCase()}`] : []), ...paragraphes] };
}
