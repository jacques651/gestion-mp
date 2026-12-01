// Planning d'exécution · échelle adaptée au délai (jours, semaines ou mois) et dates réelles si le démarrage est connu.
// Délai de 4 jours : colonnes jour par jour, du 05/01 au 08/01 ; délai de 90 jours : semaines S1 à S13.

/** Délai jusqu'auquel une date de démarrage est exigée (sinon on ne sait pas à quelle période correspondent ces jours). */
export const DELAI_COURT_JOURS = 31;

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const deux = (n: number) => String(n).padStart(2, '0');
const lire = (iso: string) => { const [a, m, j] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j)); };
const ecrire = (d: Date) => `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}-${deux(d.getUTCDate())}`;
const plus = (iso: string, jours: number) => { const d = lire(iso); d.setUTCDate(d.getUTCDate() + jours); return ecrire(d); };
export const dateCourte = (iso: string) => { const d = lire(iso); return `${deux(d.getUTCDate())}/${deux(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };

/** Dernier jour d'exécution : démarrage + délai − 1 (un délai de 4 jours du 05/01 finit le 08/01). */
export function dateFin(debut: string, delaiJours: number): string {
  return plus(debut, Math.max(1, delaiJours) - 1);
}

export interface EchellePlanning {
  /** Nombre de jours par colonne : 1 (jours), 7 (semaines) ou 30 (mois) */
  pas: 1 | 7 | 30;
  /** libellé (J1, S3, « lun. », « janv. 27 ») et, pour les jours et semaines datés, la date JJ/MM en seconde ligne */
  colonnes: { libelle: string; date?: string }[];
  /** « du 05/01/2027 au 08/01/2027 (4 jours) », ou null sans date de démarrage */
  periode: string | null;
  /** Délai court sans date de démarrage : la période ne peut pas être située */
  demarrageManquant: boolean;
}

export function echellePlanning(delaiJours: number, debut?: string | null): EchellePlanning {
  const pas: 1 | 7 | 30 = delaiJours <= DELAI_COURT_JOURS ? 1 : delaiJours <= 182 ? 7 : 30;
  const n = Math.max(1, Math.ceil(delaiJours / pas));
  const valide = !!debut && /^\d{4}-\d{2}-\d{2}$/.test(debut);
  const colonnes = Array.from({ length: n }, (_, i) => {
    if (!valide) return { libelle: `${pas === 1 ? 'J' : pas === 7 ? 'S' : 'M'}${i + 1}` };
    const iso = plus(debut!, i * pas);
    const d = lire(iso);
    if (pas === 1) return { libelle: JOURS[d.getUTCDay()], date: `${deux(d.getUTCDate())}/${deux(d.getUTCMonth() + 1)}` };
    if (pas === 7) return { libelle: `S${i + 1}`, date: `${deux(d.getUTCDate())}/${deux(d.getUTCMonth() + 1)}` };
    return { libelle: `${MOIS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` };
  });
  return { pas, colonnes, periode: valide ? `du ${dateCourte(debut!)} au ${dateCourte(dateFin(debut!, delaiJours))} (${delaiJours} jour${delaiJours > 1 ? 's' : ''})` : null,
    demarrageManquant: !valide && delaiJours <= DELAI_COURT_JOURS };
}
