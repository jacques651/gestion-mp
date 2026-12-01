// Partie 23.4 · Clé privée du fournisseur CHIFFRÉE par une phrase secrète (scrypt + AES-256-GCM).
// Le fichier chiffré (licence-cle/cle-privee.chiffree.json) peut être versionné sur GitHub :
// sans la phrase secrète, il est inutilisable. Toute machine qui a le projet peut alors émettre des licences.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

export const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const fichierPrive = path.join(racine, 'licence-fournisseur/cle-privee.pem');
export const fichierChiffre = path.join(racine, 'licence-cle/cle-privee.chiffree.json');
const fichierPublicTs = path.join(racine, 'backend/src/licence/cle-publique.ts');

// Coût scrypt : rend une attaque par force brute de la phrase très lente (≈ 0,3 s par essai)
const SCRYPT = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
export const LONGUEUR_MIN_PHRASE = 12;

/** Chiffre la clé privée PEM avec la phrase secrète. */
export function chiffrerCle(pem, phrase) {
  const sel = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cle = crypto.scryptSync(phrase.normalize('NFC'), sel, 32, SCRYPT);
  const c = crypto.createCipheriv('aes-256-gcm', cle, iv);
  const donnees = Buffer.concat([c.update(pem, 'utf8'), c.final()]);
  return { v: 1, kdf: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, sel: sel.toString('base64'), iv: iv.toString('base64'),
    tag: c.getAuthTag().toString('base64'), donnees: donnees.toString('base64') };
}

/** Déchiffre ; lève une erreur claire si la phrase est fausse. */
export function dechiffrerCle(f, phrase) {
  const cle = crypto.scryptSync(phrase.normalize('NFC'), Buffer.from(f.sel, 'base64'), 32, { N: f.N, r: f.r, p: f.p, maxmem: SCRYPT.maxmem });
  const d = crypto.createDecipheriv('aes-256-gcm', cle, Buffer.from(f.iv, 'base64'));
  d.setAuthTag(Buffer.from(f.tag, 'base64'));
  try {
    return Buffer.concat([d.update(Buffer.from(f.donnees, 'base64')), d.final()]).toString('utf8');
  } catch {
    throw new Error('Phrase secrète incorrecte.');
  }
}

/** Clé publique embarquée dans le logiciel (backend/src/licence/cle-publique.ts). */
export function clePubliqueEmbarquee(source = fs.readFileSync(fichierPublicTs, 'utf8')) {
  const m = source.match(/CLE_PUBLIQUE_FOURNISSEUR\s*=\s*("(?:[^"\\]|\\.)*")/);
  return m ? JSON.parse(m[1]).trim() : null;
}

/** La clé privée correspond-elle à la clé publique embarquée ? (sinon les licences seraient refusées) */
export function correspond(pemPrive, pemPublic) {
  const derivee = crypto.createPublicKey(pemPrive).export({ type: 'spki', format: 'pem' }).toString().trim();
  return derivee === pemPublic?.trim();
}

/** Phrase secrète : variable GMP_PHRASE_LICENCE, sinon saisie masquée au clavier. */
export function demanderPhrase(question) {
  if (process.env.GMP_PHRASE_LICENCE) return Promise.resolve(process.env.GMP_PHRASE_LICENCE);
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let masque = false;
    rl._writeToOutput = (s) => { if (!masque) { rl.output.write(s); masque = true; } else if (s.includes('\n')) rl.output.write('\n'); else rl.output.write('*'); };
    rl.question(question, (r) => { rl.close(); ok(r); });
  });
}

/**
 * Clé privée utilisable pour signer : le .pem local s'il correspond à la clé publique embarquée,
 * sinon la clé chiffrée (phrase demandée). Refuse toute clé qui ne correspond pas.
 */
export async function clePriveeValide() {
  const publique = clePubliqueEmbarquee();
  if (fs.existsSync(fichierPrive)) {
    const pem = fs.readFileSync(fichierPrive, 'utf8');
    if (correspond(pem, publique)) return pem;
    console.warn('Attention : licence-fournisseur/cle-privee.pem ne correspond pas à la clé publique du logiciel : ignorée.');
  }
  if (!fs.existsSync(fichierChiffre)) throw new Error('Aucune clé valide : ni cle-privee.pem correspondante, ni licence-cle/cle-privee.chiffree.json. Lancez « npm run licence:chiffrer » sur le PC qui possède la bonne clé.');
  const pem = dechiffrerCle(JSON.parse(fs.readFileSync(fichierChiffre, 'utf8')), await demanderPhrase('Phrase secrète des licences : '));
  if (!correspond(pem, publique)) throw new Error('La clé chiffrée ne correspond pas à la clé publique du logiciel.');
  return pem;
}
