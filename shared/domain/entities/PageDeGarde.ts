// Partie 10 du manuel (Checklist) · Page de garde du dossier de soumission
export const MENTIONS_PAGE_DE_GARDE = ['DOSSIER ADMINISTRATIF', 'OFFRE TECHNIQUE', 'OFFRE FINANCIÈRE'] as const;
export type MentionPageDeGarde = (typeof MENTIONS_PAGE_DE_GARDE)[number];

/** Réglages enregistrés par marché (la mention dépend de l'enveloppe et se choisit au téléchargement). */
export interface PageDeGarde {
  marcheId: number;
  titre: string;
  sousTitre: string;
  avecLogo: boolean;
}

/** Valeurs proposées tant que l'utilisateur n'a rien enregistré. */
export function pageDeGardeParDefaut(m: { id: number; numeroDao: string; objetMarche: string }): PageDeGarde {
  return {
    marcheId: m.id,
    titre: `Réponse au Dossier d'Appel d'Offres ${m.numeroDao.trim()}`,
    sousTitre: m.objetMarche.replace(/\s+/g, ' ').trim(),
    avecLogo: true,
  };
}

/** Contrôle des réglages saisis : messages d'erreur (vide si tout va bien). */
export function validerPageDeGarde(d: Partial<PageDeGarde>): string[] {
  const p: string[] = [];
  if (typeof d.titre !== 'string' || !d.titre.trim()) p.push('titre obligatoire');
  else if (d.titre.length > 200) p.push('titre (200 caractères maximum)');
  if (typeof d.sousTitre !== 'string') p.push('sous-titre attendu');
  else if (d.sousTitre.length > 600) p.push('sous-titre (600 caractères maximum)');
  if (d.avecLogo !== undefined && typeof d.avecLogo !== 'boolean') p.push('avecLogo booléen');
  return p;
}

/**
 * Partie 4 · Modèle de page de garde inspiré du DAO AGRIDI :
 * « RÉPONSE AU DOSSIER DE DEMANDE DE PRIX N°… » et « POUR LES TRAVAUX DE… ».
 */
export function modelePageDeGardeDao(m: { numeroDao: string; objetMarche: string }): { titre: string; sousTitre: string } {
  const num = m.numeroDao.replace(/\s+/g, ' ').trim();
  const ref = num.replace(/^(DPX|AOO|AOR|AOI|DAO)\s*/i, '');
  const type = /^DPX/i.test(num) ? 'DE DEMANDE DE PRIX' : /^AOR/i.test(num) ? "D'APPEL D'OFFRES RESTREINT" : /^AOI/i.test(num) ? "D'APPEL D'OFFRES INTERNATIONAL" : "D'APPEL D'OFFRES";
  const objet = m.objetMarche.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '');
  const pluriel = /^(travaux|fournitures|prestations|services|[ée]tudes)\b/i.test(objet);
  const sousTitre = /^pour\b/i.test(objet) ? objet : `POUR ${pluriel ? 'LES ' : ''}${objet}`;
  return { titre: `RÉPONSE AU DOSSIER ${type} ${/^N°/i.test(ref) ? ref : `N°${ref}`}`.slice(0, 200), sousTitre: sousTitre.toUpperCase().slice(0, 600) };
}
