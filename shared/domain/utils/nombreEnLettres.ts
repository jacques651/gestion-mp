// Partie 5.2 — Conversion d'un montant en toutes lettres (orthographe traditionnelle française)
// Placé dans shared/domain : utilisé par le PDF (backend) et par l'aperçu du formulaire (frontend).

const UNITES = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
];
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

/** 0 à 99. `final` : le nombre termine le montant (accord de « quatre-vingts »). */
function moinsDeCent(n: number, final: boolean): string {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10);
  let u = n % 10;
  if (d === 7 || d === 9) u += 10; // soixante-dix…, quatre-vingt-dix…
  const base = DIZAINES[d];
  if (u === 0) return d === 8 && final ? 'quatre-vingts' : base;
  if (u === 1 && d !== 8 && d !== 9) return `${base} et un`;
  if (u === 11 && d === 7) return `${base} et onze`;
  return `${base}-${UNITES[u]}`;
}

/** 0 à 999. */
function moinsDeMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100);
  const reste = n % 100;
  const parties: string[] = [];
  if (c > 0) {
    // « cents » au pluriel seulement s'il termine le nombre
    parties.push(c === 1 ? 'cent' : `${UNITES[c]} cent${reste === 0 && final ? 's' : ''}`);
  }
  if (reste > 0 || c === 0) parties.push(moinsDeCent(reste, final));
  return parties.join(' ');
}

/**
 * Montant entier en lettres, première lettre en majuscule.
 * ex : 2 950 000 → « Deux millions neuf cent cinquante mille ».
 * Les décimales sont arrondies à l'unité (FCFA sans centimes).
 */
export function nombreEnLettres(montant: number): string {
  if (!Number.isFinite(montant)) throw new Error('Montant invalide');
  let n = Math.round(Math.abs(montant));
  if (n > 999_999_999_999) throw new Error('Montant trop élevé (maximum 999 milliards)');

  const milliards = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const milliers = Math.floor((n % 1e6) / 1e3);
  const reste = n % 1e3;
  const parties: string[] = [];

  if (milliards) parties.push(`${moinsDeMille(milliards, true)} milliard${milliards > 1 ? 's' : ''}`);
  if (millions) parties.push(`${moinsDeMille(millions, true)} million${millions > 1 ? 's' : ''}`);
  // « mille » est invariable et « un mille » ne se dit pas
  if (milliers) parties.push(milliers === 1 ? 'mille' : `${moinsDeMille(milliers, false)} mille`);
  if (reste || parties.length === 0) parties.push(moinsDeMille(reste, true));

  const texte = (montant < 0 ? 'moins ' : '') + parties.join(' ');
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** Montant en chiffres avec espaces simples (compatibles avec les polices PDF standard) : 2 950 000 */
export function formaterMontant(montant: number): string {
  return Math.round(montant).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
