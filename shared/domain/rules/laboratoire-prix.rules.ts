// Lot 7 · Laboratoire de prix (partie invisible de l'offre financière) :
// prix d'achat → transport → douane et taxes selon la catégorie de matériel → prix de revient → marge → prix de vente,
// puis « prix retenu » libre (arrondi commercial), reporté dans le BPU et le devis.

/** Taux d'une catégorie de matériel (en %). Base des droits et taxes : valeur rendue (achat + transport). */
export interface TauxCategorie {
  code: string; libelle: string;
  transportPct: number; droitDouanePct: number; redevanceStatPct: number; pcsPct: number; pcPct: number; transitPct: number;
}
export const CHAMPS_TAUX = ['transportPct', 'droitDouanePct', 'redevanceStatPct', 'pcsPct', 'pcPct', 'transitPct'] as const;
export const LIBELLES_TAUX: Record<(typeof CHAMPS_TAUX)[number], string> = {
  transportPct: 'Transport', droitDouanePct: 'Droit de douane', redevanceStatPct: 'Redevance statistique', pcsPct: 'PCS (UEMOA)', pcPct: 'PC (CEDEAO)', transitPct: 'Transit et manutention',
};

/**
 * Taux pré-remplis (usuels au Burkina Faso, tarif extérieur commun UEMOA : droit de douane 0, 5, 10, 20 ou 35 %,
 * redevance statistique 1 %, PCS 1 %, PC CEDEAO 0,5 %). Indicatifs : chaque entreprise les ajuste dans le laboratoire.
 */
export const TAUX_DEFAUT: TauxCategorie[] = [
  { code: 'LOCAL', libelle: 'Achat local (sans douane)', transportPct: 3, droitDouanePct: 0, redevanceStatPct: 0, pcsPct: 0, pcPct: 0, transitPct: 0 },
  { code: 'INFORMATIQUE', libelle: 'Informatique et électronique (importé)', transportPct: 8, droitDouanePct: 5, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 2 },
  { code: 'SOLAIRE', libelle: 'Équipements solaires (importés)', transportPct: 10, droitDouanePct: 0, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 2 },
  { code: 'GROUPES', libelle: 'Groupes électrogènes et machines (importés)', transportPct: 10, droitDouanePct: 10, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 2 },
  { code: 'ELECTRIQUE', libelle: 'Matériel électrique et climatisation (importé)', transportPct: 10, droitDouanePct: 20, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 2 },
  { code: 'VEHICULES', libelle: 'Véhicules et engins (importés)', transportPct: 12, droitDouanePct: 20, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 3 },
  { code: 'MOBILIER', libelle: 'Mobilier (importé)', transportPct: 12, droitDouanePct: 20, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 2 },
  { code: 'MEDICAL', libelle: 'Équipements médicaux (importés)', transportPct: 10, droitDouanePct: 5, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 2 },
  { code: 'CONSOMMATION', libelle: 'Produits de consommation (importés)', transportPct: 10, droitDouanePct: 20, redevanceStatPct: 1, pcsPct: 1, pcPct: 0.5, transitPct: 2 },
];

/** Saisie d'une ligne du laboratoire. */
export interface EntreePrix { categorie: string; prixAchat: number; autresFrais: number; margePct: number; prixRetenu: number | null }

export interface CalculPrix {
  prixAchat: number; transport: number; valeurRendue: number;
  droitDouane: number; redevanceStat: number; pcs: number; pc: number; transit: number;
  /** Somme douane + redevance + PCS + PC + transit */
  taxes: number; autresFrais: number; prixRevient: number; marge: number; prixVente: number;
  /** Prix reporté dans l'offre : prix retenu s'il est saisi, sinon prix de vente calculé. */
  prixFinal: number;
  /** Marge réelle obtenue avec le prix final, en % du prix de revient (null si prix de revient nul). */
  margeReellePct: number | null;
}

const f = (n: number) => Math.round(n);

/** Calcul pur, arrondi au franc. */
export function calculerPrixLigne(e: EntreePrix, t: TauxCategorie): CalculPrix {
  const prixAchat = f(e.prixAchat);
  const transport = f((prixAchat * t.transportPct) / 100);
  const valeurRendue = prixAchat + transport;
  const part = (p: number) => f((valeurRendue * p) / 100);
  const droitDouane = part(t.droitDouanePct), redevanceStat = part(t.redevanceStatPct), pcs = part(t.pcsPct), pc = part(t.pcPct), transit = part(t.transitPct);
  const taxes = droitDouane + redevanceStat + pcs + pc + transit;
  const autresFrais = f(e.autresFrais);
  const prixRevient = valeurRendue + taxes + autresFrais;
  const marge = f((prixRevient * e.margePct) / 100);
  const prixVente = prixRevient + marge;
  const prixFinal = e.prixRetenu !== null && e.prixRetenu > 0 ? f(e.prixRetenu) : prixVente;
  return { prixAchat, transport, valeurRendue, droitDouane, redevanceStat, pcs, pc, transit, taxes, autresFrais, prixRevient, marge, prixVente, prixFinal,
    margeReellePct: prixRevient > 0 ? Math.round(((prixFinal - prixRevient) / prixRevient) * 1000) / 10 : null };
}

export function validerEntreePrix(e: Partial<EntreePrix>): string[] {
  const p: string[] = [];
  const montant = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e12;
  if (typeof e.categorie !== 'string' || !e.categorie) p.push('catégorie obligatoire');
  if (!montant(e.prixAchat)) p.push('prix d’achat positif ou nul');
  if (!montant(e.autresFrais)) p.push('autres frais positifs ou nuls');
  if (typeof e.margePct !== 'number' || !Number.isFinite(e.margePct) || e.margePct < 0 || e.margePct > 500) p.push('marge entre 0 et 500 %');
  if (e.prixRetenu !== null && e.prixRetenu !== undefined && !montant(e.prixRetenu)) p.push('prix retenu positif');
  return p;
}

export function validerTaux(t: Partial<TauxCategorie>): string[] {
  const p: string[] = [];
  if (typeof t.code !== 'string' || !/^[A-Z0-9_]{1,30}$/.test(t.code)) p.push('code de catégorie invalide');
  if (typeof t.libelle !== 'string' || !t.libelle.trim() || t.libelle.length > 120) p.push('libellé obligatoire (120 caractères maximum)');
  for (const k of CHAMPS_TAUX) if (typeof t[k] !== 'number' || !Number.isFinite(t[k]) || t[k]! < 0 || t[k]! > 300) p.push(`${LIBELLES_TAUX[k]} entre 0 et 300 %`);
  return p;
}

/** Catégorie proposée d'après la désignation (modifiable). */
export function categorieProposee(designation: string): string {
  const t = designation.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/ordinateur|imprimante|serveur|onduleur|switch|routeur|photocopieu|videoprojecteur|ecran|tablette/.test(t)) return 'INFORMATIQUE';
  if (/solaire|photovolta|panneau|regulateur|lampadaire/.test(t)) return 'SOLAIRE';
  if (/groupe electrogene|electrogene|pompe|moteur|compresseur|machine/.test(t)) return 'GROUPES';
  if (/climatis|split|cable|disjoncteur|refrigera|congelateur|ventilateur|luminaire|lampe/.test(t)) return 'ELECTRIQUE';
  if (/vehicule|moto|camion|pick|tracteur|engin/.test(t)) return 'VEHICULES';
  if (/table|chaise|armoire|bureau|meuble|banc|etagere/.test(t)) return 'MOBILIER';
  if (/medical|stethoscope|tensiometre|lit d|thermometre|laboratoire/.test(t)) return 'MEDICAL';
  return 'LOCAL';
}
