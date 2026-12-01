// Projet · Documents générés du schéma « offre technique / offre financière » :
// présentation de l'entreprise, détermination des prix, facture pro forma, liste des fournitures et calendrier de livraison.
import type { DonneesFormulaire, Formulaire } from '@domain/utils/formulaires';
import { avecArticle, lotCourt } from '@domain/utils/formulaires';
import { formaterMontant, nombreEnLettres } from '@domain/utils/nombreEnLettres';

/** Ligne de l'offre financière utile aux documents (DQE du marché). */
export interface LigneDocument {
  numItem: string; designation: string; unite: string | null; quantite: number; prixUnitaireHT: number; totalHT: number;
  alerteMercuriale: 'CONFORME' | 'DEPASSEMENT' | 'OFFRE_BASSE' | 'HORS_MERCURIALE';
}

export interface TotauxDocument { totalHT: number; tva: number; totalTTC: number }

const objet = (d: DonneesFormulaire) => d.marche.objetMarche.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '');
const qte = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
const valeur = (v: unknown) => (v === null || v === undefined || String(v).trim() === '' ? '·' : String(v).trim());

/** Présentation de l'entreprise : identité, moyens (personnel, matériel) et principales références. */
export function construirePresentation(d: DonneesFormulaire, moyens: { experts: number; materiels: number }): Formulaire {
  const e = d.entreprise;
  const depuis = e.anneeEnregistrement ? `, créée en ${e.anneeEnregistrement}` : '';
  // Références déjà triées : celles du domaine du marché d'abord
  const refs = d.similaires.slice(0, 8);
  return {
    titre: 'PRÉSENTATION DE L’ENTREPRISE',
    paragraphes: [
      `${e.raisonSociale}${depuis}, est une entreprise de droit burkinabè${e.adresse ? ` installée à ${e.adresse}` : ''}. Elle soumissionne au présent dossier pour ${avecArticle(objet(d))}${lotCourt(d.marche.lot) ? ` (${lotCourt(d.marche.lot)})` : ''}.`,
      '1. IDENTIFICATION',
    ],
    tableau: { entetes: ['Rubrique', 'Renseignement'], largeurs: [0.38, 0.62], lignes: [
      ['Raison sociale', e.raisonSociale],
      ['Forme juridique', valeur(e.formeJuridique)],
      ['Capital social', e.capitalSocial ? `${e.capitalSocial} F CFA` : '·'],
      ['Numéro IFU', valeur(e.ifu)],
      ['Numéro RCCM', valeur(e.rccm)],
      ['Numéro CNSS', valeur(e.numeroCnss)],
      ['Année d’enregistrement', valeur(e.anneeEnregistrement)],
      ['Catégorie / agrément', valeur(e.categorie)],
      ['Adresse', valeur(e.adresse)],
      ['Téléphone', [e.telephone, e.telephone2].filter((x) => x?.trim()).join(' / ') || '·'],
      ['Email', valeur(e.email)],
      ['Site web', valeur(e.siteWeb)],
      ['Domaines d’activité', valeur(e.domainesActivite)],
      ['Promoteur', valeur(e.promoteurNom)],
      ['Représentant légal', [e.signataireNom, e.qualiteSignataire].filter((x) => x?.trim()).join(', ') || '·'],
    ] },
    suite: [
      '2. MOYENS HUMAINS ET MATÉRIELS',
      moyens.experts || moyens.materiels
        ? `L’entreprise dispose ${[moyens.experts ? `de ${moyens.experts} personnel${moyens.experts > 1 ? 's' : ''} qualifié${moyens.experts > 1 ? 's' : ''}` : '', moyens.materiels ? `de ${moyens.materiels} matériel${moyens.materiels > 1 ? 's' : ''} dans son parc` : ''].filter(Boolean).join(' et ')}, détaillés dans les parties « Personnel » et « Matériels » du présent dossier.`
        : 'Les moyens humains et matériels affectés au marché sont détaillés dans les parties « Personnel » et « Matériels » du présent dossier.',
      '3. PRINCIPALES RÉFÉRENCES',
      ...(refs.length
        ? refs.map((r) => `· ${r.annee} · ${r.objet} · ${r.client} · ${formaterMontant(r.montant)} F CFA`)
        : ['Les références de l’entreprise figurent dans la partie « Marchés similaires ».']),
    ],
  };
}

/** Détermination des prix : base de chaque prix unitaire (mercuriale ou étude de marché) et composantes du prix. */
export function construireDeterminationPrix(d: DonneesFormulaire, lignes: LigneDocument[], o: { epicentre: string; utiliserMercuriale: boolean }): Formulaire {
  const base = (l: LigneDocument) => {
    if (!o.utiliserMercuriale) return 'Prix du marché (étude de prix)';
    if (l.alerteMercuriale === 'HORS_MERCURIALE') return 'Hors mercuriale : étude de marché';
    return `Mercuriale ${o.epicentre}`;
  };
  return {
    titre: 'DÉTERMINATION DES PRIX',
    paragraphes: [
      'Les prix unitaires de la présente offre sont établis hors taxes, en francs CFA, et comprennent :',
      'a) le déboursé sec : fournitures et matériaux rendus sur site, main-d’œuvre, matériel et transport ;',
      'b) les frais généraux de l’entreprise, les frais de chantier et les aléas ;',
      'c) le bénéfice de l’entreprise.',
      o.utiliserMercuriale
        ? `Ils ont été comparés aux prix de référence de la mercuriale de l’épicentre ${o.epicentre} ; les articles absents de la mercuriale sont justifiés par une étude de marché.`
        : 'Ils résultent d’une étude de marché auprès des fournisseurs et des prix pratiqués par l’entreprise.',
    ],
    tableau: { entetes: ['N°', 'Désignation', 'U', 'Qté', 'P.U. HT', 'Base du prix'], largeurs: [0.07, 0.4, 0.08, 0.09, 0.13, 0.23],
      lignes: lignes.map((l) => [l.numItem, l.designation, l.unite ?? '', qte(l.quantite), formaterMontant(l.prixUnitaireHT), base(l)]) },
  };
}

/** Facture pro forma : lignes, total HT, TVA, total TTC et arrêté en lettres. */
export function construireProforma(d: DonneesFormulaire, lignes: LigneDocument[], t: TotauxDocument, numero: string): Formulaire {
  const taux = t.totalHT ? Math.round((t.tva / t.totalHT) * 100) : 0;
  return {
    titre: `FACTURE PRO FORMA N° ${numero}`,
    paragraphes: [`Client : ${d.marche.autoriteContractante.replace(/\s+/g, ' ').trim()}`, `Objet : ${objet(d)}${d.marche.lot ? ` · ${d.marche.lot}` : ''}`],
    tableau: { entetes: ['N°', 'Désignation', 'U', 'Qté', 'P.U. HT', 'Montant HT'], largeurs: [0.07, 0.45, 0.08, 0.1, 0.14, 0.16], lignes: [
      ...lignes.map((l) => [l.numItem, l.designation, l.unite ?? '', qte(l.quantite), formaterMontant(l.prixUnitaireHT), formaterMontant(l.totalHT)]),
      ['', 'TOTAL HT', '', '', '', formaterMontant(t.totalHT)],
      ['', `TVA (${taux} %)`, '', '', '', formaterMontant(t.tva)],
      ['', 'TOTAL TTC', '', '', '', formaterMontant(t.totalTTC)],
    ] },
    suite: [`Arrêtée la présente facture pro forma à la somme de : ${nombreEnLettres(t.totalTTC)} (${formaterMontant(t.totalTTC)}) francs CFA TTC.`,
      'Validité de l’offre : conforme aux exigences du dossier de consultation.'],
  };
}

/** Liste des fournitures et calendrier de livraison : chaque article livré au plus tard à la fin du délai. */
export function construireListeFournitures(d: DonneesFormulaire, lignes: LigneDocument[], delaiJours: number | null): Formulaire {
  const delai = delaiJours ? `${delaiJours} jours` : '[délai à préciser]';
  return {
    titre: 'LISTE DES FOURNITURES ET CALENDRIER DE LIVRAISON',
    paragraphes: [`Les fournitures ci-dessous seront livrées au lieu indiqué par la ${d.marche.autoriteContractante.replace(/\s+/g, ' ').trim()}, dans un délai de ${delai} à compter de la notification du marché ou de la réception du bon de commande.`],
    tableau: { entetes: ['N°', 'Désignation', 'Unité', 'Quantité', 'Délai de livraison'], largeurs: [0.07, 0.5, 0.11, 0.12, 0.2],
      lignes: lignes.map((l) => [l.numItem, l.designation, l.unite ?? '', qte(l.quantite), delaiJours ? `J + ${delaiJours}` : 'À préciser']) },
    suite: ['Les fournitures sont neuves, conformes aux spécifications techniques du dossier et accompagnées de leurs fiches techniques et, le cas échéant, de l’autorisation du fabricant.'],
  };
}
