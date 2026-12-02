// Lettre de soumission conforme au DAO : le modèle est repris TEL QUEL du dossier (Section III, formulaires de soumission) ;
// seuls les champs entre crochets […] sont renseignés. Les paragraphes optionnels (« [Ou … ») peuvent être retirés.
import { nombreEnLettres, formaterMontant } from '@domain/utils/nombreEnLettres';

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'");

/** En-tête du modèle : « Lettre de soumission (de l'offre) », « Formulaire de soumission », « Modèle de lettre de soumission ». */
const TITRE = /^(mod[eè]le\s+de\s+)?(lettre|formulaire)\s+de\s+soumission(\s+de\s+l['’]offre)?(\s+(technique|financi[eè]re))?\s*$/i;
/** Formulaire suivant : fin du modèle */
const SUIVANT = /^(section\s+[ivx]+|formulaires?\s+d[eu]|mod[eè]les?\s+d[eu]|bordereau|devis|cadre\s+d[eu]|garantie\s+de|d[eé]claration\s+de|lettre\s+d['’]engagement|procuration|formulaire\s+[a-z]{2,})/i;

/**
 * Extrait le modèle de lettre de soumission du texte du DAO (null si introuvable).
 * Le sommaire (« Lettre de soumission … 11 ») est ignoré : on retient le titre suivi d'un texte à compléter.
 */
export function extraireModeleLettre(texte: string): string | null {
  const lignes = texte.split(/\r?\n/).map((l) => l.replace(/\s+$/, ''));
  for (let i = 0; i < lignes.length; i++) {
    if (!TITRE.test(lignes[i].trim())) continue;
    const suite = lignes.slice(i + 1, i + 8).join('\n');
    // Un vrai modèle : des champs entre crochets et une formule d'engagement ou une date
    if (!/\[[^\]]{4,}\]/.test(suite) || !/(date|attention|nous|soussign)/i.test(suite)) continue;
    const corps: string[] = [];
    for (let j = i + 1; j < lignes.length && corps.length < 120; j++) {
      const l = lignes[j].trim();
      if (j > i + 3 && SUIVANT.test(l) && !/\[/.test(l)) break;
      corps.push(lignes[j]);
      if (/^annexe\s*:/i.test(l)) break;
    }
    const m = [lignes[i].trim(), ...corps].join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return m.length > 200 ? m : null;
  }
  return null;
}

/** Paragraphe du modèle : texte, consigne (tout entre crochets, non imprimée), paragraphe optionnel (« [Ou »). */
export interface ParagrapheModele { index: number; texte: string; consigne: boolean; optionnel: boolean }

export function paragraphesModele(modele: string): ParagrapheModele[] {
  // Variante « [Ou … » : elle peut courir sur plusieurs lignes, jusqu'à la ligne qui la referme (« … ]; »)
  let dansVariante = false;
  return modele.split('\n').map((t) => t.replace(/^[ \t]+|\s+$/g, '')).filter(Boolean).map((texte, index) => {
    const debut = /^\[\s*ou\b/i.test(texte);
    const optionnel = debut || dansVariante;
    if (debut) dansVariante = !/\]\s*[;.]?\s*$/.test(texte.replace(/^\[\s*ou\b/i, '')) || /^\[\s*ou\s*$/i.test(texte);
    else if (dansVariante && /\]\s*[;.]?\s*$/.test(texte)) dansVariante = false;
    // Ligne entière de consigne : « [Le soumissionnaire remplit la lettre…] »
    return { index, texte, consigne: /^\[[^\[\]]+\]\.?$/.test(texte) && texte.length > 60, optionnel };
  });
}

/** Paragraphes retirés par défaut : les variantes (« [Ou … ») */
export const exclusParDefaut = (modele: string) => paragraphesModele(modele).filter((p) => p.optionnel).map((p) => p.index);

/** Variante en ligne « … ou [Insérer …] » : retirée quand ce champ reste vide */
const VARIANTE_EN_LIGNE = /\s+ou\s+\[([^\[\]]+)\]/gi;

/** Champs à renseigner : contenus des crochets (sans crochets imbriqués), dans l'ordre, sans doublon. */
export function champsModele(modele: string): string[] {
  const vus = new Set<string>();
  const r: string[] = [];
  for (const p of paragraphesModele(modele)) {
    if (p.consigne) continue;
    for (const m of p.texte.matchAll(/\[([^\[\]]+)\]/g)) {
      const c = m[1].trim();
      if (/^(ou|\(?uniquement)/i.test(c) || vus.has(c)) continue;
      vus.add(c);
      r.push(c);
    }
  }
  return r;
}

export interface DonneesPreremplissage {
  date: string; lieu: string; autorite: string; numeroDao: string; objet: string; lot: string | null;
  totalHT: number; totalTTC: number; raisonSociale: string; signataire: string | null; qualite: string | null;
  delaiJours: number | null; adresse: string | null;
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = (iso: string) => { const [a, m, j] = iso.split('-').map(Number); return `${j} ${MOIS[m - 1]} ${a}`; };
const enLettres = (n: number) => `${nombreEnLettres(n).toLowerCase()} (${formaterMontant(n)})`;

/** Valeur proposée pour un champ d'après son libellé (vide si l'application ne la connaît pas). */
export function proposerValeur(champ: string, d: DonneesPreremplissage): string {
  const c = sansAccent(champ);
  if (/signature\b/.test(c) && !/date/.test(c)) return '';
  if (/additif/.test(c)) return 'NÉANT';
  if (/date/.test(c)) return dateLongue(d.date);
  if (/autorite contractante|maitre d'ouvrage/.test(c)) return d.autorite;
  if (/rabais|modalites/.test(c)) return 'NÉANT';
  if (/sous-traitance|sous traitance/.test(c)) return 'NÉANT';
  if (/minimum et maximum/.test(c)) return '';
  // Montant TTC du devis, en lettres et en chiffres (le modèle ajoute lui-même « FCFA » après le champ)
  if (/prix total|montant total|montant de l'offre|prix de l'offre/.test(c)) return enLettres(d.totalTTC);
  if (/avis|numero|n°|reference du dossier|dao|appel d'offres|demande de prix/.test(c) && !/nom complet/.test(c)) return d.numeroDao;
  if (/description|objet|travaux|fournitures|prestations/.test(c)) return `${d.objet}${d.lot ? ` (${d.lot})` : ''}`;
  if (/delai/.test(c)) return d.delaiJours ? `${nombreEnLettres(d.delaiJours).toLowerCase()} (${d.delaiJours}) jours` : '';
  if (/personne signataire|nom complet de la personne|nom du signataire/.test(c)) return d.signataire ?? '';
  if (/capacite|qualite|en tant que/.test(c)) return d.qualite ?? '';
  if (/candidat|soumissionnaire|entreprise|societe/.test(c)) return d.raisonSociale;
  if (/adresse/.test(c)) return d.adresse ?? '';
  if (/lieu/.test(c)) return d.lieu;
  return '';
}

export interface SaisieLettreDao { valeurs: Record<string, string>; exclus: number[] }

/** Paragraphes imprimés : consignes retirées, paragraphes exclus retirés, champs remplacés (vide : « [ … ] » conservé). */
export function rendreLettreDao(modele: string, s: SaisieLettreDao): { texte: string; titre: boolean; manquant: boolean }[] {
  return paragraphesModele(modele).filter((p) => !p.consigne && !s.exclus.includes(p.index)).map((p) => {
    let manquant = false;
    const texte = p.texte.replace(VARIANTE_EN_LIGNE, (tout, c: string) => (s.valeurs[c.trim()]?.trim() ? ` ou ${s.valeurs[c.trim()].trim()}` : ''))
      .replace(/\[([^\[\]]+)\]/g, (tout, c: string) => {
      const v = s.valeurs[c.trim()];
      if (v && v.trim()) return v.trim();
      if (/^(ou|\(?uniquement)/i.test(c.trim()) || /signature\b/i.test(c) && !/date/i.test(c)) return /signature/i.test(c) ? '' : tout;
      manquant = true;
      return tout;
    });
    return { texte, titre: p.index === 0, manquant };
  });
}

/** Champs encore vides (hors signature manuscrite et alternatives). */
export function champsManquants(modele: string, s: SaisieLettreDao): string[] {
  const exclus = new Set(paragraphesModele(modele).filter((p) => s.exclus.includes(p.index)).map((p) => p.texte));
  const enLigne = new Set([...modele.matchAll(VARIANTE_EN_LIGNE)].map((m) => m[1].trim()));
  return champsModele(modele).filter((c) => !(s.valeurs[c]?.trim()) && !/signature\b/i.test(c.replace(/date.*/i, '')) && !enLigne.has(c)
    && ![...exclus].some((t) => t.includes(`[${c}]`)));
}
