// Sécurité — anti-bruteforce : compteur en mémoire des échecs de connexion, par email
import { enregistrerEchec, minutesDeBlocageRestantes, type EtatTentatives } from '@domain/rules/securite.rules';

const tentatives = new Map<string, EtatTentatives>();
const TAILLE_MAX = 10_000; // borne mémoire (en cas d'essais sur de très nombreux emails)

const cle = (email: string) => email.trim().toLowerCase();

/** Minutes de blocage restantes pour cet email (0 = connexion autorisée). */
export function minutesBloque(email: string, maintenant = Date.now()): number {
  return minutesDeBlocageRestantes(tentatives.get(cle(email)), maintenant);
}

/** Échec : incrémente le compteur (emails inconnus compris, pour ne pas révéler quels comptes existent). */
export function signalerEchec(email: string, maintenant = Date.now()): number {
  if (tentatives.size >= TAILLE_MAX) purger(maintenant);
  const etat = enregistrerEchec(tentatives.get(cle(email)), maintenant);
  tentatives.set(cle(email), etat);
  return minutesDeBlocageRestantes(etat, maintenant);
}

/** Succès : remise à zéro. */
export function reinitialiser(email: string): void {
  tentatives.delete(cle(email));
}

/** Supprime les entrées sans blocage en cours (et, si besoin, les plus anciennes). */
function purger(maintenant: number): void {
  for (const [k, v] of tentatives) if (v.blockedUntil <= maintenant) tentatives.delete(k);
  while (tentatives.size >= TAILLE_MAX) tentatives.delete(tentatives.keys().next().value!);
}

/** Pour les tests. */
export function viderTentatives(): void {
  tentatives.clear();
}
