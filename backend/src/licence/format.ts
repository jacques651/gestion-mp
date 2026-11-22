// Partie 23.1 — Format et vérification des clés de licence (Ed25519, 100 % hors-ligne)
// Clé : « GMP1-<contenu base64url>.<signature base64url> »
// Le contenu est signé par la clé PRIVÉE du fournisseur ; le logiciel ne contient que la clé PUBLIQUE.
import crypto from 'node:crypto';

export const PREFIXE_LICENCE = 'GMP1-';

export interface ContenuLicence {
  v: 1;
  empreinte: string; // empreinte du poste autorisé (XXXX-XXXX-XXXX-XXXX-XXXX)
  client: string; // nom du client
  emisLe: string; // AAAA-MM-JJ
  expireLe: string | null; // AAAA-MM-JJ ou null (licence perpétuelle)
}

export type ResultatLicence =
  | { valide: true; licence: ContenuLicence }
  | { valide: false; raison: string };

const b64url = (b: Buffer) => b.toString('base64url');

/** Utilisé par l'outil du fournisseur (scripts/licence) et par les tests. */
export function signerLicence(contenu: ContenuLicence, clePriveePem: string): string {
  const donnees = Buffer.from(JSON.stringify(contenu), 'utf8');
  const signature = crypto.sign(null, donnees, clePriveePem);
  return `${PREFIXE_LICENCE}${b64url(donnees)}.${b64url(signature)}`;
}

/**
 * Vérifie une clé : signature, poste et date d'expiration.
 * Fonction pure (pas d'accès disque) : la date du jour est passée en paramètre.
 */
export function verifierLicence(cle: string, empreinte: string, clePubliquePem: string, aujourdhui: string): ResultatLicence {
  const propre = cle.replace(/\s+/g, '');
  if (!propre.startsWith(PREFIXE_LICENCE)) return { valide: false, raison: 'Format de clé inconnu (elle doit commencer par GMP1-).' };
  const [contenuB64, signatureB64, ...reste] = propre.slice(PREFIXE_LICENCE.length).split('.');
  if (!contenuB64 || !signatureB64 || reste.length) return { valide: false, raison: 'Clé incomplète ou mal copiée.' };

  let donnees: Buffer;
  let signatureOk = false;
  try {
    donnees = Buffer.from(contenuB64, 'base64url');
    signatureOk = crypto.verify(null, donnees, clePubliquePem, Buffer.from(signatureB64, 'base64url'));
  } catch {
    return { valide: false, raison: 'Clé illisible.' };
  }
  if (!signatureOk) return { valide: false, raison: "Clé invalide : elle n'a pas été émise par le fournisseur." };

  let contenu: ContenuLicence;
  try {
    contenu = JSON.parse(donnees.toString('utf8'));
  } catch {
    return { valide: false, raison: 'Clé illisible.' };
  }
  if (contenu.v !== 1) return { valide: false, raison: 'Version de licence non prise en charge.' };
  if (contenu.empreinte !== empreinte) {
    return { valide: false, raison: "Cette clé a été émise pour un autre poste. Vérifiez l'empreinte transmise au fournisseur." };
  }
  if (contenu.expireLe && contenu.expireLe < aujourdhui) {
    return { valide: false, raison: `Licence expirée depuis le ${contenu.expireLe.split('-').reverse().join('/')}.` };
  }
  return { valide: true, licence: contenu };
}

/** Empreinte lisible à partir de 10 octets : 35E2-E971-15E6-5394-38B9 */
export function formaterEmpreinte(octets: Buffer): string {
  return octets.toString('hex').toUpperCase().match(/.{4}/g)!.join('-');
}
