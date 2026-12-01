// Partie 23.4 — OUTIL FOURNISSEUR : crée la paire de clés de signature (une seule fois).
// - Clé PRIVÉE : licence-fournisseur/cle-privee.pem (à garder secrète, hors Git et hors Docker)
// - Clé PUBLIQUE : écrite dans backend/src/licence/cle-publique.ts (embarquée dans le logiciel)
// Usage : npm run licence:init
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dossier = path.join(racine, 'licence-fournisseur');
const fichierPrive = path.join(dossier, 'cle-privee.pem');
const fichierPublicTs = path.join(racine, 'backend/src/licence/cle-publique.ts');

// Garde-fou : une clé publique officielle est déjà en place (licences vendues). En créer une autre
// rendrait toutes ces licences invalides. Ailleurs que sur le PC d'origine, utiliser la clé chiffrée.
const dejaEnPlace = /BEGIN PUBLIC KEY/.test(fs.readFileSync(fichierPublicTs, 'utf8'));
if (dejaEnPlace && !fs.existsSync(fichierPrive) && !process.argv.includes('--force')) {
  console.error('Une clé publique officielle existe déjà. Ne créez pas de nouvelle paire : utilisez « npm run licence:generer » (clé chiffrée, phrase secrète).');
  console.error('Pour vraiment repartir de zéro (toutes les licences existantes deviendront invalides) : npm run licence:init -- --force');
  process.exit(1);
}
fs.mkdirSync(dossier, { recursive: true });
let clePublique;
if (fs.existsSync(fichierPrive)) {
  console.log('Clé privée existante conservée :', fichierPrive);
  clePublique = crypto.createPublicKey(fs.readFileSync(fichierPrive, 'utf8'));
} else {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(fichierPrive, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  clePublique = publicKey;
  console.log('Nouvelle clé privée créée :', fichierPrive);
}
const pem = clePublique.export({ type: 'spki', format: 'pem' }).toString().trim();
fs.writeFileSync(fichierPublicTs, `// Partie 23.1 — Clé publique du fournisseur (générée par « npm run licence:init »).
// Remplacée automatiquement par le script ; ne contient AUCUN secret.
export const CLE_PUBLIQUE_FOURNISSEUR = ${JSON.stringify(pem + '\n')};
`);
console.log('Clé publique écrite dans', fichierPublicTs);
console.log('IMPORTANT : sauvegardez licence-fournisseur/cle-privee.pem en lieu sûr. Sans elle, plus aucune licence ne pourra être émise.');
