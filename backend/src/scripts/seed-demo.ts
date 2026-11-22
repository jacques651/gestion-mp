// Partie 26 — Données de démonstration : entreprise, compte administrateur, 2 marchés réalistes de 3 lignes
// Idempotent : relancer le script ne crée pas de doublons.
// Usage : npm run seed:demo                       (développement, serveur arrêté)
//         npm run seed:demo:docker                (Docker : arrête le conteneur, exécute, redémarre)
// Toutes les données sont FICTIVES (entreprise, personnes, prix) : elles servent uniquement aux démonstrations.
import { and, eq } from 'drizzle-orm';
import { client, db, initDB } from '@backend/db/index';
import { exigerBaseLibre } from '@backend/db/verrou';
import { entreprises, marches, utilisateurs } from '@backend/db/schema';
import { hasherMotDePasse } from '@backend/services/securite.service';
import { ajouterLigne, listerLignes } from '@backend/services/lignes.service';
import {
  importerMercurialeBtpExemple, importerMercurialeExemple, EPICENTRE_BTP_EXEMPLE, EPICENTRE_EXEMPLE,
} from '@backend/scripts/mercuriale-exemple';

export const DEMO = {
  email: 'admin@admin.bf',
  motDePasse: 'Admin123!',
  entreprise: {
    raisonSociale: 'BTP SAHEL SARL', ifu: '12345678', regimeImposition: 'RNI', statutJeunePme: true,
    // Adresse de démonstration : avenue réelle de Ouagadougou, sans numéro (entreprise fictive)
    adresse: 'Avenue Kwame Nkrumah, Ouagadougou', telephone: '+226 25 00 00 00', email: 'contact@btpsahel.bf',
    banqueCaution: 'Coris Bank International', qualiteSignataire: 'Directeur Général',
  },
};

const dansJours = (n: number) => new Date(Date.now() + n * 86_400_000);

/** Pour chaque marché : une ligne en DÉPASSEMENT, une CONFORME, une OFFRE BASSE. */
const MARCHES_DEMO = [
  {
    numeroDao: 'AOO N°2026-042', objetMarche: 'Fourniture de matériel informatique pour le Ministère de la Santé',
    autoriteContractante: 'Ministère de la Santé', nomPrm: 'Mme Awa OUEDRAOGO', epicentre: EPICENTRE_EXEMPLE, jours: 21, caution: 400000,
    lignes: [
      ['05.10', 10, 690000],  // ordinateurs portables : max 600 000 → DÉPASSEMENT
      ['05.20', 4, 150000],   // imprimantes : moyen 150 000 → CONFORME
      ['05.30', 10, 55000],   // onduleurs : < 70 % de 95 000 → OFFRE BASSE
    ],
  },
  {
    numeroDao: 'AOO N°2026-078', objetMarche: "Construction d'un centre de santé à Bobo-Dioulasso",
    autoriteContractante: 'Ministère de la Santé', nomPrm: 'M. Issa SAWADOGO', epicentre: EPICENTRE_BTP_EXEMPLE, jours: 35, caution: 1500000,
    lignes: [
      ['07.03', 600, 7500],   // ciment : max 7 000 → DÉPASSEMENT
      ['07.10', 400, 5200],   // fer à béton : moyen 5 200 → CONFORME
      ['07.21', 40, 13000],   // gravier : < 70 % de 21 000 → OFFRE BASSE
    ],
  },
] as const;

async function principal(): Promise<void> {
  exigerBaseLibre(process.argv.includes('--force'));
  await initDB();

  // 1. Mercuriales d'exemple (nécessaires aux alertes)
  const ouaga = await importerMercurialeExemple();
  const bobo = await importerMercurialeBtpExemple();
  console.log(`Mercuriale : ${ouaga.resume.inseres + ouaga.resume.misAJour} articles (${EPICENTRE_EXEMPLE}), `
    + `${bobo.resume.inseres + bobo.resume.misAJour} articles BTP (${EPICENTRE_BTP_EXEMPLE}).`);

  // 2. Entreprise de démonstration
  let [e] = await db.select().from(entreprises).where(eq(entreprises.ifu, DEMO.entreprise.ifu));
  if (!e) [e] = await db.insert(entreprises).values(DEMO.entreprise).returning();
  console.log(`Entreprise : ${e.raisonSociale} (IFU ${e.ifu}).`);

  // 3. Compte administrateur (mot de passe haché bcrypt, changement obligatoire à la 1re connexion)
  const [u] = await db.select().from(utilisateurs).where(eq(utilisateurs.email, DEMO.email));
  if (!u) {
    await db.insert(utilisateurs).values({
      email: DEMO.email, motDePasseHache: await hasherMotDePasse(DEMO.motDePasse), nom: 'Administrateur', role: 'ADMIN',
      entrepriseId: e.id, doitChangerMotDePasse: true,
    });
    console.log(`Compte créé : ${DEMO.email} / ${DEMO.motDePasse} (à changer dès la première connexion).`);
  } else {
    console.log(`Compte existant conservé : ${DEMO.email}.`);
  }

  // 4. Marchés et lignes (le statut mercuriale est calculé par le même service que l'interface)
  for (const md of MARCHES_DEMO) {
    let [m] = await db.select().from(marches).where(and(eq(marches.numeroDao, md.numeroDao), eq(marches.entrepriseId, e.id)));
    if (!m) {
      [m] = await db.insert(marches).values({
        entrepriseId: e.id, numeroDao: md.numeroDao, objetMarche: md.objetMarche, autoriteContractante: md.autoriteContractante,
        epicentreExecution: md.epicentre, dateLimiteDepot: dansJours(md.jours), montantCautionExige: String(md.caution), nomPrm: md.nomPrm,
      }).returning();
    }
    if ((await listerLignes(m.id)).length === 0) {
      for (const [codeArticle, quantite, prixUnitaireHT] of md.lignes) {
        await ajouterLigne(m.id, md.epicentre, { codeArticle, quantite, prixUnitaireHT });
      }
    }
    const lignes = await listerLignes(m.id);
    console.log(`Marché ${md.numeroDao} (${md.epicentre}) : ${lignes.map((l) => l.alerteMercuriale).join(', ')}.`);
  }
  console.log('Démonstration prête.');
}

principal()
  .catch((err) => { console.error((err as Error).message); process.exitCode = 1; })
  .finally(() => client.close());
