// Profil du DAO : tout ce que le DAO impose au dossier, lu dans son texte (tableaux « a | b | c »), avec la clause d'origine.
// Validé par l'utilisateur puis figé avec le dossier ; la checklist, les formulaires, les contrôles et le dossier final le suivent.
// Le DAO type DGCMEF ne sert que de valeur par défaut quand le DAO ne précise pas un point.

import { extraireModelesFormulaires } from '@domain/utils/formulaires-dao';

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'");

export type StatutChamp = 'TROUVE' | 'A_VERIFIER' | 'ABSENT';
export interface ChampProfil<T> { valeur: T; source: string | null; statut: StatutChamp }
export interface PosteExige { poste: string; nombre: number; qualification: string; experienceAnnees: string; similaires: string }
export interface MaterielExigeDao { designation: string; nombre: string }
export interface GarantieLot { lot: string; montant: number }
/** Colonnes d'un formulaire-tableau de la Section III (MTC, MAT, PER-1…) */
export interface ColonnesFormulaire { code: string; titre: string; colonnes: string[] }

export interface ProfilDao {
  garanties: ChampProfil<GarantieLot[]>;
  formeGarantie: ChampProfil<string | null>;
  copies: ChampProfil<number | null>;
  mentionEnveloppe: ChampProfil<string | null>;
  adresseDepot: ChampProfil<string | null>;
  validiteJours: ChampProfil<number | null>;
  visiteSite: ChampProfil<string | null>;
  agrement: ChampProfil<string | null>;
  personnel: ChampProfil<PosteExige[]>;
  materiel: ChampProfil<MaterielExigeDao[]>;
  formulaires: ChampProfil<ColonnesFormulaire[]>;
  /** Texte des formulaires dont le DAO fournit le modèle (ELI-1.1, déclaration de garantie, engagement…) */
  modeles?: Record<string, string>;
  /** Signature du modèle (titres des formulaires de la Section III), pour la bibliothèque */
  signature: string[];
  valide: boolean;
}

const champ = <T>(valeur: T, source: string | null, trouve: boolean): ChampProfil<T> => ({ valeur, source, statut: trouve ? 'TROUVE' : 'ABSENT' });

const UNITES: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
/** « deux (02) copies » → 2 ; « 3 » → 3 */
export function nombreDans(t: string): number | null {
  const p = t.match(/\((\d{1,3})\)/) ?? t.match(/\b(\d{1,3})\b/);
  if (p) return Number(p[1]);
  const m = sansAccent(t).match(/\b(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\b/);
  return m ? UNITES[m[1]] : null;
}
/** « huit cent mille (800 000) F CFA » → 800000 */
const montantDans = (t: string): number | null => { const m = t.match(/\(([\d\s.]{3,})\)/) ?? t.match(/(\d[\d\s.]{2,})\s*F/i); return m ? Number(m[1].replace(/[\s.]/g, '')) : null; };

/** Ligne d'une clause des données particulières : « IC 15.7 | texte ». */
function clause(lignes: string[], code: RegExp): { texte: string; source: string } | null {
  const i = lignes.findIndex((l) => code.test(l));
  if (i < 0) return null;
  const [tete, ...reste] = lignes[i].split('|');
  return { texte: (reste.join('|') || lignes[i + 1] || '').trim(), source: tete.trim() };
}

/** Tableau « a | b | c » qui suit une ligne d'en-tête reconnue ; s'arrête à la première ligne qui n'est pas un tableau. */
function tableauApres(lignes: string[], entete: RegExp): string[][] {
  const i = lignes.findIndex((l) => l.includes('|') && entete.test(sansAccent(l)));
  if (i < 0) return [];
  const r: string[][] = [];
  for (let k = i + 1; k < lignes.length && lignes[k].includes('|'); k++) r.push(lignes[k].split('|').map((c) => c.trim()));
  return r;
}

/** Titres des formulaires-tableaux de la Section III et leurs colonnes (ligne d'en-tête du tableau). */
const FORMULAIRES_TABLEAUX: [string, RegExp][] = [
  ['PLAN_CHARGE', /^formulaire mtc|plan de charge de l'entreprise/],
  ['PERSONNEL', /^formulaire per-1|liste et composition des equipes/],
  ['MATERIEL', /^formulaire mat\b|liste du materiel et de l'outillage/],
  ['MARCHES_RESILIES', /marches? resilies/],
  ['LITIGES', /litiges en cours/],
  ['MARCHES_SIMILAIRES', /marches? similaires/],
  ['PROVENANCE_MATERIAUX', /provenance des materiaux/],
];

export function extraireProfilDao(texte: string): ProfilDao {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Garantie de soumission (IC 15.2) : montant par lot
  const g = clause(lignes, /^IC\s*15\.2\b/);
  const garanties: GarantieLot[] = [];
  if (g) for (const m of g.texte.matchAll(/lot\s*(\d+)\s*:\s*([^;]+)/gi)) { const v = montantDans(m[2]); if (v) garanties.push({ lot: `Lot ${m[1]}`, montant: v }); }
  if (g && !garanties.length) { const v = montantDans(g.texte); if (v) garanties.push({ lot: 'Marché', montant: v }); }
  const f = clause(lignes, /^IC\s*15\.1\b/);
  const forme = f ? (/declaration/.test(sansAccent(f.texte)) && /garantie financiere|garantie de soumission/.test(sansAccent(f.texte)) ? 'Déclaration de garantie ou garantie financière' : /declaration/.test(sansAccent(f.texte)) ? 'Déclaration de garantie' : 'Garantie financière') : null;

  const c = clause(lignes, /^IC\s*15\.7\b/);
  const e = clause(lignes, /^IC\s*15\.8\s*\(?b\)?/);
  const a = clause(lignes, /^IC\s*15\.8\s*\(?a\)?/);
  const v = lignes.find((l) => /valables? pour une periode de/.test(sansAccent(l)));
  const vis = clause(lignes, /^IC\s*6\.3\b/);
  const ag = clause(lignes, /^IC\s*9\.1\s*\(f\)/);
  const agType = ag ? sansAccent(ag.texte).match(/agrement technique de (?:type|categorie)s?\s*([a-z]\d?[\w ,]*?)(?:\s+minimum|\s+est|\s*\.|,)/) : null;

  // Annexe A : personnel clé et matériel minimum
  const pers = tableauApres(lignes, /\bposte\b.*\bnombre\b/).filter((r) => r.length >= 3 && r[1]).map((r) => ({
    poste: r[1], nombre: nombreDans(r[2] ?? '') ?? 1, qualification: r[3] ?? '', experienceAnnees: (r[4] ?? '').replace(/^-$/, ''), similaires: (r[5] ?? '').replace(/^-$/, ''),
  }));
  const mat = tableauApres(lignes, /type et caracteristiques du materiel/).filter((r) => r.length >= 2 && r[1]).map((r) => ({ designation: r[1], nombre: r[2] ?? '' }));

  // Section III : colonnes des formulaires-tableaux, dans le modèle du DAO
  const formulaires: ColonnesFormulaire[] = [];
  lignes.forEach((l, i) => {
    const s = sansAccent(l);
    const code = FORMULAIRES_TABLEAUX.find(([, r]) => r.test(s))?.[0];
    if (!code || formulaires.some((x) => x.code === code) || /\d+$/.test(l)) return;
    const k = lignes.slice(i + 1, i + 6).findIndex((x) => x.includes('|'));
    if (k < 0) return;
    const colonnes = lignes[i + 1 + k].split('|').map((x) => x.trim()).filter(Boolean);
    if (colonnes.length >= 3) formulaires.push({ code, titre: /^formulaire/i.test(l) ? `${l} : ${lignes[i + 1]}` : l, colonnes });
  });
  const signature = lignes.filter((l) => /^formulaire\s+[a-z]{2,4}\s*[–-]?\s*[\d.]*$/i.test(l) || /^mod[eè]le d/i.test(l)).map((l) => l.replace(/\s+/g, ' '));

  return {
    garanties: champ(garanties, g?.source ?? null, garanties.length > 0),
    formeGarantie: champ(forme, f?.source ?? null, !!forme),
    copies: champ(c ? nombreDans(c.texte) : null, c?.source ?? null, !!c && nombreDans(c.texte) !== null),
    mentionEnveloppe: champ(e ? e.texte.replace(/^.*?suivantes?\s*:\s*/i, '') : null, e?.source ?? null, !!e),
    adresseDepot: champ(a ? a.texte.replace(/^.*?suivante\s*:\s*/i, '').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim() : null, a?.source ?? null, !!a),
    validiteJours: champ(v ? nombreDans(v.replace(/^.*?periode de/i, '')) : null, v ? 'IC 14' : null, !!v),
    visiteSite: champ(vis ? vis.texte.slice(0, 300) : null, vis?.source ?? null, !!vis),
    agrement: champ(agType ? agType[1].trim().toUpperCase() : ag && /oui/i.test(ag.texte) ? 'Requis' : null, ag?.source ?? null, !!agType),
    personnel: champ(pers, pers.length ? 'Annexe A · Personnel-clés' : null, pers.length > 0),
    materiel: champ(mat, mat.length ? 'Annexe A · Matériel' : null, mat.length > 0),
    formulaires: champ(formulaires, formulaires.length ? 'Section III' : null, formulaires.length > 0),
    modeles: extraireModelesFormulaires(texte),
    signature,
    valide: false,
  };
}

/** Différences entre deux signatures de modèles (formulaires ajoutés et retirés). */
export function comparerSignatures(nouvelle: string[], connue: string[]): { ajoutes: string[]; retires: string[] } {
  const n = new Set(nouvelle.map(sansAccent)), c = new Set(connue.map(sansAccent));
  return { ajoutes: nouvelle.filter((x) => !c.has(sansAccent(x))), retires: connue.filter((x) => !n.has(sansAccent(x))) };
}

/** Montant de garantie du lot du marché (« Lot 1 : … » → garantie du lot 1), sinon la seule garantie. */
export function garantieDuLot(p: ProfilDao, lot: string | null): number | null {
  const l = p.garanties.valeur;
  const n = lot?.match(/lot\s*(\d+)/i)?.[1];
  return (n ? l.find((x) => x.lot === `Lot ${n}`) : null)?.montant ?? (l.length === 1 ? l[0].montant : null);
}
