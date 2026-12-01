// Pièces du personnel et du matériel, sur le modèle d'un dossier monté (dossier BADINI) :
// pour chaque expert et chaque lot, attestation de travail, déclaration et attestation de disponibilité ;
// pour chaque engin loué ou mis à disposition, attestation de mise à disposition à faire signer par le propriétaire.
import { avecArticle, lotCourt, type DonneesFormulaire, type Formulaire } from '@domain/utils/formulaires';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';

export interface ExpertPiece {
  nomComplet: string; postePropose: string;
  experiences: { periode?: string; employeur?: string; poste?: string }[];
}
export interface MaterielPiece {
  designation: string; immatriculation: string | null; marque?: string | null;
  proprietaireNom?: string | null; proprietaireQualite?: string | null;
}

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const objet = (d: DonneesFormulaire) => avecArticle(d.marche.objetMarche.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, ''));
const lotMaj = (d: DonneesFormulaire) => { const l = lotCourt(d.marche.lot); return l ? l.toUpperCase().replace(/LOT\s*(\d+)/, (_, n: string) => `LOT : ${n.padStart(2, '0')}`) : null; };
const signataire = (d: DonneesFormulaire) => d.entreprise.signataireNom?.trim() || '[nom du gérant]';
const qualite = (d: DonneesFormulaire) => d.entreprise.qualiteSignataire?.trim() || 'Gérant';
const fonction = (q: string) => q.replace(/^(le|la|l['’])\s*/i, '');

/** Référence du dossier en toutes lettres : « dossier de demande de prix n°2026-004/… pour les travaux de … ». */
export function referenceLongue(d: DonneesFormulaire): string {
  const num = d.marche.numeroDao.replace(/\s+/g, ' ').trim();
  const type = /^D?DPX|^DP\b|demande de prix/i.test(num) ? 'dossier de demande de prix' : /^AO|appel d/i.test(num) ? 'dossier d’appel d’offres' : 'dossier';
  const ref = num.replace(/^(D?DPX|DP|AOO|AOR|AOI|DAO)?\s*N\s*[°º]?\s*/i, '');
  return `${type} n°${ref} pour ${objet(d)}`;
}

/** Année d'entrée dans l'entreprise : première expérience chez elle (sinon à compléter). */
export function anneeEntree(x: ExpertPiece, raisonSociale: string): string {
  const cible = sansAccent(raisonSociale).replace(/\b(sarl|sa|sas|suarl)\b/g, '').trim();
  const chez = x.experiences.filter((e) => cible && sansAccent(e.employeur ?? '').includes(cible));
  const annees = chez.map((e) => (e.periode ?? '').match(/\b(19|20)\d{2}\b/)?.[0]).filter((a): a is string => !!a).sort();
  return annees[0] ?? '[année]';
}

export function construireAttestationTravail(d: DonneesFormulaire, x: ExpertPiece): Formulaire {
  return { titre: 'ATTESTATION DE TRAVAIL', sansEnTete: true, paragraphes: [
    `Je soussigné(e), ${signataire(d)}, ${fonction(qualite(d))} de l’entreprise ${d.entreprise.raisonSociale}, atteste avoir employé ${x.nomComplet} au sein de mon entreprise en qualité de ${x.postePropose.toLowerCase()} pour la période allant de ${anneeEntree(x, d.entreprise.raisonSociale)} à nos jours.`,
    'En foi de quoi la présente attestation lui est délivrée pour servir et valoir ce que de droit.',
  ] };
}

export function construireDeclarationPersonnel(d: DonneesFormulaire, x: ExpertPiece): Formulaire {
  const date = dateEnFrancais(d.date);
  return { titre: 'DÉCLARATION', sansEnTete: true, signataire: false, paragraphes: [
    'Je soussigné certifie que les renseignements susmentionnés décrivent fidèlement ma personne, mes qualifications et mon expérience.',
    'Je confirme que je suis disponible comme certifié ci-après et le serai durant la période d’engagement sur le poste qui m’est destiné, comme indiqué dans l’Offre.',
    'Je reconnais que toute fausse déclaration ou omission dans le présent formulaire :',
    '- pourra être prise en compte lors de l’évaluation de l’Offre ;',
    '- pourra entraîner ma disqualification de l’Offre ;',
    '- pourra entraîner mon renvoi du Marché.',
    `Nom du personnel clé : ${x.nomComplet}`,
    'Signature :',
    `Date : ${date}`,
    `Nom du Représentant autorisé du Soumissionnaire : ${signataire(d)}`,
    'Signature :',
    `Date : ${date}`,
  ] };
}

export function construireDisponibilite(d: DonneesFormulaire, x: ExpertPiece): Formulaire {
  const lot = lotMaj(d);
  return { titre: 'ATTESTATION DE DISPONIBILITÉ', sansEnTete: true, signataire: { qualite: 'Signature', nom: x.nomComplet }, paragraphes: [
    `Nom : ${x.nomComplet}`,
    `Fonction : ${x.postePropose}`,
    `Conformément aux instructions de l’Entrepreneur, je m’engage par la présente à être libre de tout engagement et disponible comme ${x.postePropose.toLowerCase()} pour ${objet(d)}.`,
    ...(lot ? [`# ${lot}`] : []),
    'Cette attestation de disponibilité prendra effet dès la notification de l’ordre de démarrage des travaux à l’entrepreneur et restera valable jusqu’à la fin desdits travaux.',
  ] };
}

/** Attestation de mise à disposition : rédigée au nom du propriétaire, qui la signe. */
export function construireMiseADisposition(d: DonneesFormulaire, m: MaterielPiece): Formulaire {
  const e = d.entreprise;
  const proprietaire = m.proprietaireNom?.trim() || '[nom du propriétaire]';
  const coordonnees = [e.boitePostale || e.adresse, e.telephone ? `Tél : ${e.telephone}` : null].filter(Boolean).join(' – ');
  return { titre: 'ATTESTATION DE MISE À DISPOSITION', sansEnTete: true, signataire: { qualite: 'Le Propriétaire', nom: proprietaire }, paragraphes: [
    `Je soussigné(e) ${proprietaire}${m.proprietaireQualite?.trim() ? `, ${m.proprietaireQualite.trim()}` : ''}, m’engage pour toute la durée des travaux à mettre le matériel suivant à la disposition de l’entreprise ${e.raisonSociale}${coordonnees ? ` – ${coordonnees}` : ''} pour le ${referenceLongue(d)}${lotCourt(d.marche.lot) ? ` (${lotCourt(d.marche.lot)})` : ''}.`,
    `# GENRE : ${m.designation.toUpperCase()}`,
    ...(m.marque?.trim() ? [`# MARQUE : ${m.marque.trim().toUpperCase()}`] : []),
    `# IMMATRICULATION : ${m.immatriculation?.trim() || '[à compléter]'}`,
    'En foi de quoi, la présente attestation de mise à disposition est établie pour servir et valoir ce que de droit.',
  ] };
}
