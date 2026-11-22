// Partie 10 du manuel (Checklist) · Dossier de soumission complet (enveloppes A, B, C) au format ZIP
// Partie 7 · @archiver/archiver : successeur officiel d'archiver, sans lazystream (cause de « readable-stream/passthrough »)
import { ZipArchive } from '@archiver/archiver';
import { and, desc, eq, ne } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { marches } from '@backend/db/schema';
import { LIBELLES_PIECE, TYPES_PIECE, type GroupementVue, type EntrepriseDetail, type LigneOffreVue, type MarcheVue, type PieceSecopVue } from '@domain/entities';
import { verifierDossier } from '@domain/rules/secop.rules';
import { formaterMontant, nombreEnLettres } from '@domain/utils/nombreEnLettres';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';
import { nettoyerNomFichier, versCsv } from '@domain/utils/dossier';
import { MANUEL_8_2 } from '@domain/utils/textesManuel';
import { getMarcheById } from '@backend/services/marche.service';
import { listerLignes } from '@backend/services/lignes.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { genererLettreSoumission, type OptionsLettre } from '@backend/services/pdf.service';
import { genererPageDeGarde } from '@backend/services/page-garde.service';
import { genererCvPdf, listerExperts } from '@backend/services/experts.service';
import { genererAccordGroupement, getGroupementDuMarche } from '@backend/services/groupement.service';

export type ResultatDossier =
  | { ok: true; zip: Buffer; nomFichier: string }
  | { ok: false; statut: 400 | 404; erreur: string };

const fcfa = (n: number) => `${formaterMontant(n)} F CFA`;
const ou = (v: string | null | undefined) => (v && v.trim() ? v.trim() : '·');
const SEP = '='.repeat(72);

// ---------------------------------------------------------------------------------------------
// Contenus texte (fonctions pures)
// ---------------------------------------------------------------------------------------------

/** Enveloppe A · caution de soumission (à remplacer par l'original délivré par la banque). */
function texteCaution(m: MarcheVue, e: EntrepriseDetail): string {
  return [
    'GARANTIE DE SOUMISSION (document à remplacer par l\'original)',
    SEP,
    `Marché            : ${m.numeroDao} · ${m.objetMarche}`,
    `Autorité          : ${m.autoriteContractante}`,
    `Montant exigé     : ${fcfa(m.montantCautionExige)} (${nombreEnLettres(m.montantCautionExige).toLowerCase()} francs CFA)`,
    `Garant            : ${ou(e.banqueCaution)}`,
    `Soumissionnaire   : ${e.raisonSociale} (IFU ${e.ifu})`,
    '',
    'Placez dans cette enveloppe l\'ORIGINAL de la garantie de soumission délivrée par la banque',
    'ou la compagnie d\'assurance, pour le montant exact ci-dessus, valable au moins pendant la',
    'durée de validité de l\'offre.',
  ].join('\r\n');
}

/** Partie 10 du manuel (Checklist) · pièces SECOP à joindre, statut à la date limite de dépôt. */
function texteChecklist(m: MarcheVue, pieces: PieceSecopVue[], groupement?: GroupementVue | null): string {
  const dateLimite = m.dateLimiteDepot.slice(0, 10);
  const verif = verifierDossier(pieces, dateLimite);
  const lignes = TYPES_PIECE.map((type) => {
    const valides = pieces.filter((p) => p.typePiece === type && p.dateExpiration >= dateLimite)
      .sort((a, b) => b.dateExpiration.localeCompare(a.dateExpiration));
    const statut = valides.length
      ? `[OK]       valable jusqu'au ${dateEnFrancais(valides[0].dateExpiration)}${valides[0].numeroAttestation ? ` · n° ${valides[0].numeroAttestation}` : ''}`
      : verif.piecesExpirees.includes(type) ? '[EXPIRÉE]  à renouveler avant le dépôt' : '[MANQUANTE] à obtenir';
    return `[ ] ${LIBELLES_PIECE[type].padEnd(42)} ${statut}`;
  });
  return [
    'CHECKLIST · PIÈCES ADMINISTRATIVES (SECOP) À JOINDRE',
    SEP,
    `Marché : ${m.numeroDao} · date limite de dépôt : ${dateEnFrancais(dateLimite)}`,
    '',
    ...lignes,
    '',
    // Partie 8.2 du manuel · en groupement, chaque membre fournit ses propres pièces
    ...(groupement ? [
      `GROUPEMENT : « ${MANUEL_8_2.pieces.texte} »`,
      ...groupement.membres.filter((x) => !x.estMandataire)
        .map((x) => `[ ] ${x.raisonSociale} (IFU ${x.ifu}) : ASF [ ]  CNSS [ ]  ANPE [ ]  RCCM [ ]  à jour à la date limite`),
      '[ ] Accord de groupement signé par tous les membres (accord_groupement.pdf)',
      '',
    ] : []),
    '[ ] Lettre de soumission signée et cachetée (lettre_soumission.pdf)',
    '[ ] Garantie de soumission originale (voir caution_soumission.txt)',
    '',
    verif.complet
      ? 'Dossier administratif COMPLET à la date limite de dépôt.'
      : `Dossier administratif INCOMPLET : ${[...verif.piecesManquantes, ...verif.piecesExpirees].join(', ')}.`,
    'Joignez les originaux ou copies certifiées conformes selon les exigences du DAO.',
  ].join('\r\n');
}

function textePlaceholder(titre: string, consignes: string[]): string {
  return [titre, SEP, 'Document à rédiger et à remplacer avant le dépôt.', '', ...consignes.map((c) => `· ${c}`)].join('\r\n');
}

/** Enveloppe B · marchés similaires déjà suivis par l'entreprise dans l'application. */
function texteReferences(m: MarcheVue, autres: { numeroDao: string; objetMarche: string; autoriteContractante: string; dateLimiteDepot: Date }[]): string {
  return [
    'RÉFÉRENCES · MARCHÉS SIMILAIRES',
    SEP,
    `Marché visé : ${m.numeroDao} · ${m.objetMarche}`,
    '',
    autres.length
      ? 'Marchés enregistrés dans GESTION_MP (à compléter par les attestations de bonne exécution) :'
      : 'Aucun autre marché enregistré dans GESTION_MP. Listez vos références avec leurs attestations de bonne exécution.',
    ...autres.map((a, i) => `${i + 1}. ${a.numeroDao} · ${a.objetMarche} · ${a.autoriteContractante} · dépôt le ${dateEnFrancais(a.dateLimiteDepot.toISOString().slice(0, 10))}`),
  ].join('\r\n');
}

function texteLisezMoi(m: MarcheVue, e: EntrepriseDetail, lignes: LigneOffreVue[], t: { totalHT: number; tva: number; totalTTC: number }, verifComplet: boolean): string {
  const alertes = lignes.filter((l) => l.alerteMercuriale !== 'CONFORME');
  return [
    'DOSSIER DE SOUMISSION · RÉCAPITULATIF',
    SEP,
    `Généré le        : ${dateEnFrancais(new Date().toISOString().slice(0, 10))} par GESTION_MP`,
    '',
    'MARCHÉ',
    `  Numéro DAO     : ${m.numeroDao}`,
    `  Objet          : ${m.objetMarche}`,
    `  Autorité       : ${m.autoriteContractante}`,
    `  PRM            : ${ou(m.nomPrm)}`,
    `  Date limite    : ${dateEnFrancais(m.dateLimiteDepot.slice(0, 10))}`,
    `  Épicentre      : ${m.epicentreExecution}`,
    `  Caution        : ${fcfa(m.montantCautionExige)}`,
    '',
    'ENTREPRISE',
    `  Raison sociale : ${e.raisonSociale}`,
    `  IFU            : ${e.ifu}`,
    `  Régime         : ${e.regimeImposition}`,
    '',
    'MONTANTS DE L\'OFFRE',
    `  Total HT       : ${fcfa(t.totalHT)}`,
    `  TVA            : ${fcfa(t.tva)}`,
    `  Total TTC      : ${fcfa(t.totalTTC)}`,
    `  En lettres     : ${nombreEnLettres(t.totalTTC).toUpperCase()} FRANCS CFA TTC`,
    `  Lignes         : ${lignes.length}${alertes.length ? ` · ${alertes.length} en alerte mercuriale (à revoir)` : ' · toutes conformes à la mercuriale'}`,
    '',
    'CONTENU',
    '  Enveloppe_A_Administrative/  00_page_de_garde.pdf · lettre_soumission.pdf · caution_soumission.txt · checklist.txt',
    '  Enveloppe_B_Technique/       00_page_de_garde.pdf · note_methodologique.txt · CV des experts (PDF) · references.txt',
    '  Enveloppe_C_Financiere/      00_page_de_garde.pdf · lettre_soumission.pdf · bpu.csv · dqe.csv',
    '',
    `Dossier administratif à la date limite : ${verifComplet ? 'COMPLET' : 'INCOMPLET (voir checklist.txt)'}`,
    'Les fichiers .txt marqués « à remplacer » sont des modèles : remplacez-les par les documents définitifs.',
  ].join('\r\n');
}

// ---------------------------------------------------------------------------------------------
// Assemblage du ZIP
// ---------------------------------------------------------------------------------------------

function zipEnMemoire(fichiers: { chemin: string; contenu: Buffer | string }[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 9 } });
    const morceaux: Buffer[] = [];
    archive.on('data', (c: Buffer) => morceaux.push(c));
    archive.on('end', () => resolve(Buffer.concat(morceaux)));
    archive.on('warning', reject);
    archive.on('error', reject);
    for (const f of fichiers) archive.append(f.contenu, { name: f.chemin, date: new Date() });
    void archive.finalize();
  });
}

export async function genererDossierComplet(marcheId: number, entrepriseId: number, o: OptionsLettre): Promise<ResultatDossier> {
  const detail = await getMarcheById(marcheId, entrepriseId);
  if (!detail) return { ok: false, statut: 404, erreur: 'Marché introuvable.' };
  const lignes = await listerLignes(marcheId);
  if (lignes.length === 0) return { ok: false, statut: 400, erreur: "Ajoutez au moins une ligne à l'offre financière avant de générer le dossier." };
  const entreprise = await getEntreprise(entrepriseId);
  if (!entreprise) return { ok: false, statut: 404, erreur: 'Entreprise introuvable.' };

  // Lettre de soumission (Partie 5) générée en mémoire, avec les totaux HT / TVA / TTC
  const lettre = await genererLettreSoumission(marcheId, entrepriseId, o);
  if (!lettre.ok) return lettre;

  const m = detail.marche;
  const autres = await db.select({
    numeroDao: marches.numeroDao, objetMarche: marches.objetMarche, autoriteContractante: marches.autoriteContractante, dateLimiteDepot: marches.dateLimiteDepot,
  }).from(marches).where(and(eq(marches.entrepriseId, entrepriseId), ne(marches.id, marcheId))).orderBy(desc(marches.dateLimiteDepot)).limit(20);

  // Enveloppe C · BPU (prix unitaires) et DQE (quantités × prix, totaux)
  const bpu = versCsv(['N°', 'Code article', 'Désignation', 'Unité', 'Prix unitaire HT (F CFA)', 'Alerte mercuriale'],
    lignes.map((l) => [l.numItem, l.codeArticle ?? '', l.designation, l.unite ?? '', l.prixUnitaireHT, l.alerteMercuriale]));
  const dqe = versCsv(['N°', 'Désignation', 'Unité', 'Quantité', 'Prix unitaire HT (F CFA)', 'Montant HT (F CFA)'], [
    ...lignes.map((l) => [l.numItem, l.designation, l.unite ?? '', l.quantite, l.prixUnitaireHT, l.totalHT]),
    ['', 'TOTAL HT', '', '', '', lettre.totalHT],
    ['', 'TVA', '', '', '', lettre.tva],
    ['', 'TOTAL TTC', '', '', '', lettre.totalTTC],
  ]);

  // Partie 8.2 · Accord de groupement joint à l'enveloppe A si le marché est soumis en groupement
  const groupement = await getGroupementDuMarche(marcheId, entrepriseId);
  const accord = groupement ? await genererAccordGroupement(groupement.id, entrepriseId) : null;

  // Partie 10 · Page de garde de chaque enveloppe (mention propre à l'enveloppe) et CV des experts (enveloppe B)
  const [gardeA, gardeB, gardeC] = await Promise.all((['DOSSIER ADMINISTRATIF', 'OFFRE TECHNIQUE', 'OFFRE FINANCIÈRE'] as const)
    .map((mention) => genererPageDeGarde(marcheId, entrepriseId, mention)));
  const lesExperts = await listerExperts(entrepriseId);
  const cvs = await Promise.all(lesExperts.map(async (x, i) => ({
    chemin: `Enveloppe_B_Technique/CV_${String(i + 1).padStart(2, '0')}_${nettoyerNomFichier(x.nomComplet)}.pdf`,
    contenu: await genererCvPdf(x, entreprise.raisonSociale),
  })));
  const garde = (env: string, pdf: Buffer | null) => (pdf ? [{ chemin: `${env}/00_page_de_garde.pdf`, contenu: pdf }] : []);

  const racine = `Dossier_Soumission_${nettoyerNomFichier(m.numeroDao)}`;
  const zip = await zipEnMemoire([
    ...(accord ? [{ chemin: `${racine}/Enveloppe_A_Administrative/accord_groupement.pdf`, contenu: accord.pdf }] : []),
    { chemin: `${racine}/LISEZ_MOI.txt`, contenu: texteLisezMoi(m, entreprise, lignes, lettre, !!detail.verification?.complet) },
    ...[...garde('Enveloppe_A_Administrative', gardeA), ...garde('Enveloppe_B_Technique', gardeB), ...garde('Enveloppe_C_Financiere', gardeC), ...cvs]
      .map((f) => ({ ...f, chemin: `${racine}/${f.chemin}` })),
    // Enveloppe A · administrative
    { chemin: `${racine}/Enveloppe_A_Administrative/lettre_soumission.pdf`, contenu: lettre.pdf },
    { chemin: `${racine}/Enveloppe_A_Administrative/caution_soumission.txt`, contenu: texteCaution(m, entreprise) },
    { chemin: `${racine}/Enveloppe_A_Administrative/checklist.txt`, contenu: texteChecklist(m, detail.pieces, groupement) },
    // Enveloppe B · technique
    { chemin: `${racine}/Enveloppe_B_Technique/note_methodologique.txt`, contenu: textePlaceholder('NOTE MÉTHODOLOGIQUE', [
      'Compréhension des termes de référence et du contexte', 'Organisation et méthodologie d\'exécution', 'Planning de réalisation et moyens mobilisés', 'Plan d\'assurance qualité']) },
    // Sans expert saisi : rappel de ce qu'il faut fournir ; sinon un PDF par expert (ci-dessus)
    ...(cvs.length ? [] : [{ chemin: `${racine}/Enveloppe_B_Technique/cv_experts.txt`, contenu: textePlaceholder('CV DES EXPERTS', [
      'Un CV daté et signé par expert proposé (module « Experts (CV) » du logiciel)', 'Copies des diplômes et attestations de travail', 'Lettre de disponibilité de chaque expert']) }]),
    { chemin: `${racine}/Enveloppe_B_Technique/references.txt`, contenu: texteReferences(m, autres) },
    // Enveloppe C · financière
    { chemin: `${racine}/Enveloppe_C_Financiere/lettre_soumission.pdf`, contenu: lettre.pdf },
    { chemin: `${racine}/Enveloppe_C_Financiere/bpu.csv`, contenu: bpu },
    { chemin: `${racine}/Enveloppe_C_Financiere/dqe.csv`, contenu: dqe },
  ]);
  return { ok: true, zip, nomFichier: `dossier-soumission-${nettoyerNomFichier(m.numeroDao)}.zip` };
}
