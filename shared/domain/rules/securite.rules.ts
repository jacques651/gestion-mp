// Sécurité — anti-bruteforce : règle pure de limitation des tentatives de connexion
// L'état est conservé par le serveur (en mémoire) ; cette règle ne fait que le faire évoluer.

/** Nombre d'échecs consécutifs tolérés avant blocage. */
export const MAX_TENTATIVES_CONNEXION = 5;
/** Durée du blocage après le dernier échec autorisé (15 minutes). */
export const DUREE_BLOCAGE_MS = 15 * 60 * 1000;

export interface EtatTentatives {
  attempts: number;
  blockedUntil: number; // horodatage (ms) ; 0 = pas de blocage
}

export const ETAT_INITIAL: EtatTentatives = { attempts: 0, blockedUntil: 0 };

/** Minutes restantes de blocage (0 si l'accès est autorisé). */
export function minutesDeBlocageRestantes(etat: EtatTentatives | undefined, maintenant: number): number {
  if (!etat || etat.blockedUntil <= maintenant) return 0;
  return Math.ceil((etat.blockedUntil - maintenant) / 60_000);
}

/** Échec de connexion : au 5e échec consécutif, blocage de 15 minutes et remise à zéro du compteur. */
export function enregistrerEchec(etat: EtatTentatives | undefined, maintenant: number): EtatTentatives {
  // Un blocage terminé repart de zéro
  const base = !etat || (etat.blockedUntil && etat.blockedUntil <= maintenant) ? ETAT_INITIAL : etat;
  const attempts = base.attempts + 1;
  return attempts >= MAX_TENTATIVES_CONNEXION
    ? { attempts: 0, blockedUntil: maintenant + DUREE_BLOCAGE_MS }
    : { attempts, blockedUntil: base.blockedUntil };
}

/** Message affiché à l'utilisateur bloqué. */
export function messageBlocage(minutes: number): string {
  return `Trop de tentatives. Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.`;
}
