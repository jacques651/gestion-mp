// Partie 13.4 · Une mercuriale importée doit correspondre à l'épicentre et à l'année choisis
// Fonctions pures, partagées frontend / backend.
import { EPICENTRES } from '@domain/entities/Epicentre';

/** « Bobo Dioulasso », « BOBO-DIOULASSO », « bobo_dioulasso » → « BOBODIOULASSO » */
const cle = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Années (2000 à 2099) citées dans un texte : nom de fichier ou lignes de titre du tableau. */
export function anneesCitees(texte: string): number[] {
  return [...new Set([...texte.matchAll(/(?<!\d)(20\d{2})(?!\d)/g)].map((m) => Number(m[1])))];
}

/** Épicentres officiels cités dans un texte (comparaison sans accents, espaces ni tirets). */
export function epicentresCites(texte: string): string[] {
  const t = cle(texte);
  // BOBO-DIOULASSO contient « DIOULASSO » ; OUAGADOUGOU ne contient aucun autre nom : test par inclusion
  return EPICENTRES.filter((e) => t.includes(cle(e)));
}

/**
 * Partie 13.4 · Contrôle de cohérence avant import.
 * Le nom du fichier et les lignes de titre (au-dessus des en-têtes) sont examinés :
 * une année ou un épicentre cité qui diffère de la sélection bloque l'import.
 * Rien de cité : import autorisé (fichier sans titre, l'utilisateur a choisi la version).
 * Retourne le message d'erreur, ou null si le fichier correspond.
 */
export function verifierCorrespondanceMercuriale(
  sources: { nomFichier: string; titre: string },
  epicentre: string,
  annee: number,
): string | null {
  const texte = `${sources.nomFichier.replace(/\.(xlsx|csv)$/i, '')} ${sources.titre}`;
  const annees = anneesCitees(texte);
  const epicentres = epicentresCites(texte);
  const problemes: string[] = [];
  if (annees.length && !annees.includes(annee)) problemes.push(`année ${annees.join(', ')} au lieu de ${annee}`);
  if (epicentres.length && !epicentres.some((e) => cle(e) === cle(epicentre))) {
    problemes.push(`épicentre ${epicentres.join(', ')} au lieu de ${epicentre.toUpperCase()}`);
  }
  if (!problemes.length) return null;
  return `Ce fichier ne correspond pas à la mercuriale choisie (${problemes.join(' ; ')}). `
    + 'Choisissez l\'épicentre et l\'année indiqués dans le fichier, ou importez le bon fichier.';
}

/** Catégorie d'un article : chapitre de la mercuriale, c'est-à-dire le préfixe du code (« 12.04 » → « 12 »). */
export function categorieArticle(codeArticle: string): string {
  const m = codeArticle.trim().match(/^([A-Za-z0-9]+)[.\-/ ]/);
  return (m ? m[1] : codeArticle.trim()).toUpperCase();
}
