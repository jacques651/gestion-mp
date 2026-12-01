// Partie 23.4 · OUTIL FOURNISSEUR : chiffre la clé privée par une phrase secrète, pour la versionner sur GitHub.
// À lancer UNE fois, sur le PC qui possède la bonne clé (celle qui correspond à cle-publique.ts) :
//   npm run licence:chiffrer
// Puis : git add licence-cle && git commit && git push. Sur les autres PC : npm run licence:generer (phrase demandée).
import fs from 'node:fs';
import path from 'node:path';
import { chiffrerCle, clePubliqueEmbarquee, correspond, demanderPhrase, dechiffrerCle, fichierChiffre, fichierPrive, LONGUEUR_MIN_PHRASE } from './cle-chiffree.mjs';

if (!fs.existsSync(fichierPrive)) { console.error('licence-fournisseur/cle-privee.pem absente : lancez ce script sur le PC qui possède la clé privée.'); process.exit(1); }
const pem = fs.readFileSync(fichierPrive, 'utf8');
if (!correspond(pem, clePubliqueEmbarquee())) {
  console.error('Cette clé privée NE correspond PAS à la clé publique du logiciel : les licences signées seraient refusées. Chiffrement annulé.');
  process.exit(1);
}
const phrase = await demanderPhrase(`Nouvelle phrase secrète (${LONGUEUR_MIN_PHRASE} caractères minimum) : `);
if (phrase.length < LONGUEUR_MIN_PHRASE) { console.error(`Phrase trop courte (${LONGUEUR_MIN_PHRASE} caractères minimum).`); process.exit(1); }
if (!process.env.GMP_PHRASE_LICENCE && (await demanderPhrase('Confirmez la phrase secrète : ')) !== phrase) { console.error('Les deux saisies diffèrent.'); process.exit(1); }
const f = chiffrerCle(pem, phrase);
if (dechiffrerCle(f, phrase) !== pem) { console.error('Vérification du chiffrement échouée.'); process.exit(1); }
fs.mkdirSync(path.dirname(fichierChiffre), { recursive: true });
fs.writeFileSync(fichierChiffre, JSON.stringify(f, null, 2) + '\n');
console.log(`\nClé chiffrée écrite : licence-cle/cle-privee.chiffree.json (à versionner).`);
console.log('Gardez la phrase secrète en lieu sûr : sans elle, la clé chiffrée est inutilisable.');
