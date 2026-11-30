// Partie 5 du manuel · Texte de la lettre de soumission (fonction pure, sans mise en page)
// Le texte reprend mot pour mot le modèle du manuel ; seules les zones [entre crochets] sont remplacées.
import { dateReference } from '@domain/utils/texte';
import { formaterMontant, nombreEnLettres } from '@domain/utils/nombreEnLettres';
import { calculerTVA, type RegimeImposition } from '@domain/rules/fiscalite.rules';

/** Valeur affichée quand un champ n'est pas renseigné. */
export const CHAMP_VIDE = '·';

export interface DonneesLettrePartie5 {
  entreprise: {
    raisonSociale: string;
    adresse: string | null;
    telephone: string | null;
    email: string | null;
    ifu: string | null; // null tant que non saisi (inscription simplifiée)
    banqueCaution: string | null;
    qualiteSignataire: string | null;
  };
  signataireNom: string | null;
  marche: {
    numeroDao: string;
    autoriteContractante: string;
    objetMarche: string;
    nomPrm: string | null;
    dateDepot: string; // AAAA-MM-JJ
    montantCaution: number;
  };
  totalHT: number;
  totalTTC: number;
  validiteJours: number;
  lieu: string;
}

export interface LettrePartie5 {
  entete: { libelle: string | null; valeur: string }[];
  destinataire: { libelle: string; valeur: string }[];
  objet: string;
  appel: string;
  points: string[];
  formuleFinale: string;
  faitA: string;
  signature: string[];
}

const ou = (v: string | null | undefined) => (v && v.trim() ? v.trim() : CHAMP_VIDE);

export const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « 2026-11-14 » → « 14 novembre 2026 » */
export function dateEnFrancais(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return CHAMP_VIDE;
  // Mois écrits à la main : GestionMP.exe embarque un Node.js sans données de langue française (Intl réduit à l'anglais)
  return `${d.getUTCDate()} ${MOIS_FR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « AOO N°2026-042 » → « 2026-042 » (le modèle écrit déjà « Appel d'Offres Ouvert N° »). */
export function numeroSansPrefixe(numeroDao: string): string {
  return numeroDao.trim().replace(/^(AO[OIN]?|DAO)?\s*N\s*[°o]\s*/i, '').trim() || numeroDao.trim();
}

export function construireLettrePartie5(d: DonneesLettrePartie5): LettrePartie5 {
  const e = d.entreprise;
  const m = d.marche;
  const date = dateEnFrancais(m.dateDepot);
  const signataire = [ou(d.signataireNom), e.raisonSociale].join(', ');

  return {
    // Papier en-tête de l'entreprise : Nom, Adresse, Téléphone, Email, IFU
    entete: [
      { libelle: null, valeur: ou(e.raisonSociale) },
      { libelle: 'Adresse', valeur: ou(e.adresse) },
      { libelle: 'Téléphone', valeur: ou(e.telephone) },
      { libelle: 'Email', valeur: ou(e.email) },
      { libelle: 'IFU', valeur: ou(e.ifu) },
    ],
    destinataire: [
      { libelle: "À l'attention de", valeur: ou(m.nomPrm) },
      { libelle: 'Autorité Contractante', valeur: ou(m.autoriteContractante) },
      { libelle: 'Date', valeur: date },
    ],
    objet: `Soumission pour l'Appel d'Offres Ouvert N°${numeroSansPrefixe(m.numeroDao)} relatif à ${ou(m.objetMarche)}.`,
    appel: 'Madame / Monsieur la Personne Responsable des Marchés,',
    points: [
      `1. Après avoir examiné le Dossier d'Appel d'Offres (DAO) visé en objet, dont nous vous accusons formellement réception, nous, soussignés ${signataire}, offrons d'exécuter et de livrer lesdites fournitures/travaux conformément au Cahier des Clauses Techniques Particulières (CCTP).`,
      `2. Nous nous engageons à exécuter les prestations pour la somme globale et définitive de :\n` +
        `   - En chiffres : ${formaterMontant(d.totalHT)} F CFA HT, et ${formaterMontant(d.totalTTC)} F CFA TTC.\n` +
        `   - En toutes lettres : ${nombreEnLettres(d.totalTTC).toUpperCase()} Francs CFA TTC. (Attention : le montant en lettres prévaut juridiquement en cas d'écart).`,
      '3. En transmettant cette offre, nous acceptons sans réserve toutes les dispositions des Instructions aux Candidats (IC) et des Données Particulières de l\'Appel d\'Offres (DPAO).',
      `4. Notre offre reste valable pour une période de ${d.validiteJours} jours à compter de la date limite fixée pour le dépôt des offres. Elle continuera à nous engager et pourra être acceptée à tout moment avant l'expiration de ce délai.`,
      `5. Nous joignons à la présente la garantie de soumission requise, d'un montant de ${formaterMontant(m.montantCaution)} F CFA, délivrée par la banque / la compagnie d'assurance ${ou(e.banqueCaution)}.`,
      "6. Nous certifions sur l'honneur que notre entreprise n'est pas sous le coup d'une suspension ou d'une exclusion prononcée par l'ARCOP.",
    ],
    formuleFinale: "Veuillez agréer, Madame / Monsieur la Personne Responsable des Marchés, l'assurance de notre considération distinguée.",
    faitA: `Fait à ${ou(d.lieu)}, le ${date}`,
    signature: ['Signature :', `${ou(d.signataireNom)}, ${ou(e.qualiteSignataire)}`, "Cachet commercial de l'entreprise"],
  };
}


// ---------------------------------------------------------------------------------------------
// Partie 5 · Préparation des données de la lettre : UNE seule règle pour l'aperçu à l'écran et le PDF
// ---------------------------------------------------------------------------------------------

export interface OptionsLettrePartie5 {
  validiteJours?: number;
  lieu?: string;
  estFinancementExterieur?: boolean;
  signataireNom?: string | null;
  qualiteSignataire?: string | null;
}

/** Montants de la lettre : total HT des lignes (arrondi), TVA selon le régime, TTC. */
export function montantsLettre(totauxLignesHT: number[], regimeImposition: string, financementExterieur: boolean) {
  const totalHT = Math.round(totauxLignesHT.reduce((s, x) => s + x, 0));
  const regime: RegimeImposition = regimeImposition === 'CSI' ? 'CSI' : 'RNI';
  const tva = Math.round(calculerTVA(totalHT, regime, financementExterieur));
  return { totalHT, tva, totalTTC: totalHT + tva };
}

/** Données de la lettre à partir de la fiche entreprise, du marché et des options du formulaire. */
export function preparerLettrePartie5(
  entreprise: DonneesLettrePartie5['entreprise'] & { regimeImposition: string },
  marche: { numeroDao: string; autoriteContractante: string; objetMarche: string; nomPrm: string | null; dateLimiteDepot: string | null; montantCautionExige: number },
  totauxLignesHT: number[],
  o: OptionsLettrePartie5,
  signataireParDefaut: string | null,
): DonneesLettrePartie5 & { tva: number } {
  const { totalHT, tva, totalTTC } = montantsLettre(totauxLignesHT, entreprise.regimeImposition, !!o.estFinancementExterieur);
  return {
    entreprise: { ...entreprise, qualiteSignataire: o.qualiteSignataire?.trim() || entreprise.qualiteSignataire },
    signataireNom: o.signataireNom?.trim() || signataireParDefaut,
    marche: {
      numeroDao: marche.numeroDao, autoriteContractante: marche.autoriteContractante, objetMarche: marche.objetMarche,
      nomPrm: marche.nomPrm, dateDepot: dateReference(marche.dateLimiteDepot) /* date du jour si non connue */, montantCaution: marche.montantCautionExige,
    },
    totalHT, tva, totalTTC,
    validiteJours: o.validiteJours && o.validiteJours > 0 ? Math.round(o.validiteJours) : 90,
    lieu: o.lieu?.trim() || 'Ouagadougou',
  };
}
