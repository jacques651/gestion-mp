// Partie 23.4 — OUTIL FOURNISSEUR : émet une clé de licence pour un poste client.
// Usage :
//   npm run licence:generer -- --empreinte 35E2-E971-15E6-5394-38B9 --client "BURKINA TECH SARL" [--expire 2027-12-31]
// Sans --expire : licence perpétuelle.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fichierPrive = path.join(racine, 'licence-fournisseur/cle-privee.pem');

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
  const [k, ...v] = a.trim().split(' ');
  return [k, v.join(' ').replace(/^"|"$/g, '')];
}));

const empreinte = (args.empreinte ?? '').toUpperCase();
if (!/^[0-9A-F]{4}(-[0-9A-F]{4}){4}$/.test(empreinte)) { console.error('Empreinte invalide (format XXXX-XXXX-XXXX-XXXX-XXXX).'); process.exit(1); }
if (!args.client) { console.error('--client obligatoire.'); process.exit(1); }
if (args.expire && !/^\d{4}-\d{2}-\d{2}$/.test(args.expire)) { console.error('--expire au format AAAA-MM-JJ.'); process.exit(1); }
if (!fs.existsSync(fichierPrive)) { console.error('Clé privée absente : lancez d\'abord « npm run licence:init ».'); process.exit(1); }

const contenu = { v: 1, empreinte, client: args.client, emisLe: new Date().toISOString().slice(0, 10), expireLe: args.expire || null };
const donnees = Buffer.from(JSON.stringify(contenu), 'utf8');
const signature = crypto.sign(null, donnees, fs.readFileSync(fichierPrive, 'utf8'));
const cle = `GMP1-${donnees.toString('base64url')}.${signature.toString('base64url')}`;

console.log(`\nLicence pour ${contenu.client} (poste ${empreinte}, ${contenu.expireLe ? `expire le ${contenu.expireLe}` : 'perpétuelle'}) :\n`);
console.log(cle + '\n');
