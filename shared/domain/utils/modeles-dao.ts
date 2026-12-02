// Conformité au DAO : modèle de CV du personnel repris tel quel (champs entre crochets), et ordre des pièces
// de l'offre tel que le DAO l'établit. Le dossier final suit cet ordre.

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'");

/** Titre du modèle de CV : « Curriculum vitae (CV) du personnel proposé », « Modèle de CV », « Formulaire PER-2 : CV… ». */
const TITRE_CV = /^((formulaire|mod[eè]le)\s+[\w.\- ]{0,20}[:\-–]?\s*)?(mod[eè]le\s+de\s+)?(curriculum\s+vit(a|æ)e|cv)\b/i;
/** Formulaire suivant : fin du modèle */
const SUIVANT_CV = /^(section\s+[ivx]+|formulaires?\s+(?!per)|mod[eè]les?\s+d[eu]\s+(?!cv|curriculum)|bordereau|devis|garantie\s+de|d[eé]claration\s+de|lettre\s+d|procuration|mat[eé]riel|m[eé]thodologie|planning|programme\s+de\s+travail)/i;

/**
 * Extrait le modèle de CV du texte du DAO (null si introuvable). Le sommaire est ignoré :
 * on retient un titre suivi, dans les lignes suivantes, de champs entre crochets.
 */
export function extraireModeleCv(texte: string): string | null {
  const lignes = texte.split(/\r?\n/).map((l) => l.replace(/\s+$/, ''));
  for (let i = 0; i < lignes.length; i++) {
    const t = lignes[i].trim();
    if (!TITRE_CV.test(t) || /\.{4,}\s*\d+$/.test(t) || t.length > 140) continue;
    if (!/\[[^\]]{3,}\]/.test(lignes.slice(i + 1, i + 15).join('\n'))) continue;
    const corps: string[] = [];
    for (let j = i + 1; j < lignes.length && corps.length < 150; j++) {
      const l = lignes[j].trim();
      if (j > i + 3 && SUIVANT_CV.test(l) && !/\[/.test(l)) break;
      corps.push(lignes[j]);
    }
    const m = [t, ...corps].join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return m.length > 120 ? m : null;
  }
  return null;
}

export interface DonneesCv {
  nomComplet: string; postePropose: string; dateNaissance: string | null; nationalite: string | null; telephone: string | null; email: string | null;
  anneesExperience: number; langues: string | null; raisonSociale: string; date: string; autorite: string; objet: string;
  diplomes: { annee?: string; diplome?: string; etablissement?: string }[];
  experiences: { periode?: string; employeur?: string; poste?: string; missions?: string; maitreOuvrage?: string }[];
  references: string;
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = (iso: string) => { const [a, m, j] = iso.split('-').map(Number); return m ? `${j} ${MOIS[m - 1]} ${a}` : iso; };

/** Valeur proposée pour un champ du CV d'après son libellé et la fiche de l'expert (vide si inconnue). */
export function proposerValeurCv(champ: string, d: DonneesCv): string {
  const c = sansAccent(champ);
  if (/signature\b/.test(c) && !/date/.test(c)) return '';
  if (/naissance/.test(c)) return d.dateNaissance ? dateLongue(d.dateNaissance) : '';
  if (/date/.test(c)) return dateLongue(d.date);
  if (/poste|fonction|position/.test(c)) return d.postePropose;
  if (/nationalite/.test(c)) return d.nationalite ?? '';
  if (/telephone|contact|adresse|e-?mail|coordonnees/.test(c)) return [d.telephone, d.email].filter(Boolean).join(' · ');
  if (/langue/.test(c)) return d.langues ?? '';
  if (/diplome|formation|etudes|qualification/.test(c)) return d.diplomes.map((x) => [x.annee, x.diplome, x.etablissement].filter(Boolean).join(' · ')).join('\n');
  if (/annees|nombre d'annees|anciennete/.test(c)) return d.anneesExperience ? `${d.anneesExperience} ans` : '';
  if (/experience|emplois?|employeur|carriere|antecedents/.test(c)) {
    return d.experiences.map((x) => [x.periode, x.employeur, x.poste, x.maitreOuvrage, x.missions].filter(Boolean).join(' · ')).join('\n');
  }
  if (/reference|projets?|travaux similaires|missions/.test(c)) return d.references;
  if (/candidat|soumissionnaire|entreprise|societe|employeur actuel/.test(c)) return d.raisonSociale;
  if (/autorite contractante|maitre d'ouvrage/.test(c)) return d.autorite;
  if (/nom/.test(c)) return d.nomComplet;
  return '';
}

/* ---------------------------------------------------------------------------------------------------- */
/* Ordre des pièces établi par le DAO                                                                    */
/* ---------------------------------------------------------------------------------------------------- */

/** Rubriques reconnues (dans l'ordre de test : la plus précise d'abord). */
const RUBRIQUES: [string, RegExp][] = [
  ['DECLARATION_GARANTIE', /declaration de garantie/],
  ['RECU_ACHAT', /quittance|recu d'achat|achat du (dossier|dao)/],
  ['GARANTIE', /(garantie|caution) de soumission/],
  ['CERTIFICAT_VISITE', /visite (de|du|des) (site|lieux)/],
  ['PROCURATION', /procuration|pouvoir (du|de) signataire|habilitation du signataire/],
  ['ACCORD_GROUPEMENT', /groupement/],
  ['ENGAGEMENT_DEONTOLOGIE', /deontologie|code d'ethique|lettre d'engagement/],
  ['LETTRE_SOUMISSION', /lettre de soumission|formulaire de soumission|soumission de l'offre/],
  ['MARCHES_RESILIES', /resilie/],
  ['LITIGES', /litige/],
  ['PLAN_CHARGE', /plan de charge/],
  ['PROVENANCE_MATERIAUX', /provenance/],
  ['EMPLOI_EN_COURS', /en cours d'execution/],
  ['SOUS_TRAITANCE', /sous-traitance|sous traitance/],
  ['BANQUES', /banques/],
  ['RENSEIGNEMENTS', /renseignements? sur (la societe|le candidat|le soumissionnaire|l'entreprise)|formulaire de renseignement|identification|admis a concourir/],
  ['QUALIFICATION', /qualification/],
  ['AUTORISATION_FABRICANT', /autorisation (du|de) fabricant/],
  ['FICHES_TECHNIQUES', /fiches? techniques|prospectus|catalogue/],
  ['PIECES_ADMINISTRATIVES', /pieces? administratives|situation fiscale|\bcnss\b|\baje\b|\brccm\b|attestation de non engagement/],
  ['PIECES_TECHNIQUES', /pieces? techniques|agrement|bonne (fin|execution)|marches? similaires|references? (techniques|similaires)/],
  // DAO type · formulaires de proposition technique (IC 10.1)
  ['PROPOSITION_TECHNIQUE', /proposition technique/],
  ['MOBILISATION', /mobilisation/],
  ['ORGANISATION_TRAVAUX', /organisation des travaux/],
  ['METHODOLOGIE_ESSS', /\besss\b|environnement-sante|environnement, sante/],
  ['PLANNING', /planning|calendrier d'execution|calendrier de construction|programme d'execution|chronogramme|delai d'execution/],
  ['PERSONNEL', /personnel|curriculum|\bcv\b/],
  ['MATERIEL', /materiel|equipements?/],
  ['METHODOLOGIE', /methodologie|methode d'execution|methode de realisation|note technique/],
  ['PLANS', /\bplans?\b/],
  ['PRESENTATION', /presentation de l'entreprise/],
  ['DETERMINATION_PRIX', /sous-detail|decomposition des prix|determination des prix/],
  ['BPU', /bordereau des prix|\bbpu\b/],
  ['DQE', /devis|quantitatif|\bdqe\b/],
  ['PROFORMA', /pro ?-?forma/],
  ['LISTE_FOURNITURES', /liste des fournitures|calendrier de livraison/],
];

/** Rubrique d'une ligne du DAO ou d'un titre de section du dossier (null si non reconnue). */
export function codeRubrique(texte: string): string | null {
  const t = sansAccent(texte);
  return RUBRIQUES.find(([, r]) => r.test(t))?.[0] ?? null;
}

export interface OrdreDao {
  technique: string[]; financiere: string[];
  /** Formulaires facultatifs que le DAO demande (absent : DAO non lu, rien n'est retiré) */
  mentions?: string[];
}

/** Formulaires repris seulement si le DAO les demande (selon le DAO type, chaque DAO retient ses formulaires). */
export const FORMULAIRES_SELON_DAO: [string, RegExp][] = [
  ['MARCHES_RESILIES', /marches? resilies/], ['LITIGES', /litiges en cours/], ['PROVENANCE_MATERIAUX', /provenance des materiaux/],
  ['EMPLOI_EN_COURS', /emploi du personnel et du materiel/], ['SOUS_TRAITANCE', /contrats? de sous-traitance envisages?/],
  ['BANQUES', /renseignements sur les banques/], ['METHODOLOGIE_ESSS', /\besss\b|environnement-sante-securite/],
];
/** Liste par défaut des formulaires de proposition technique (Section III du DAO type) */
const PROPOSITION_DEFAUT = ['PERSONNEL', 'MATERIEL', 'ORGANISATION_TRAVAUX', 'METHODOLOGIE', 'MOBILISATION', 'PLANNING'];

const ANCRE_TECH = /offre technique\s*(comprendra|comprend|est composee|contiendra|doit (contenir|comprendre)|se compose|:)|contenu de l'offre technique|documents? constitutifs? de l'offre technique/;
const ANCRE_FIN = /offre financiere\s*(comprendra|comprend|est composee|contiendra|doit (contenir|comprendre)|se compose|:)|contenu de l'offre financiere|documents? constitutifs? de l'offre financiere/;
const ANCRE_GENERALE = /documents? constitutifs? de l'offre|l'offre (comprendra|comprend|contiendra)|pieces? (a fournir|constitutives)/;

/** Rubriques successives à partir d'une ligne d'ancrage (jusqu'à 80 lignes, arrêt sur une autre ancre). */
function lireListe(lignes: string[], debut: number, stop: RegExp | null): string[] {
  const r: string[] = [];
  for (let j = debut; j < Math.min(lignes.length, debut + 80); j++) {
    const l = sansAccent(lignes[j]);
    // Paragraphe long après au moins un élément : la liste est finie
    if (j > debut && r.length && lignes[j].length > 220) break;
    // Fin de la liste : autre ancre, nouvelle section ou nouvelle clause (« IC 12.1 », « 12. »)
    if (j > debut && (stop?.test(l) || /^(section|chapitre|partie)\s+[ivx\d]+\b|^(ic|is|ido|dpao)\s*\d+|^formulaires? de (proposition|qualification|soumission)/.test(l))) break;
    if (/\.{4,}\s*\d+\s*$/.test(lignes[j])) continue; // ligne de sommaire
    // Après l'ancre : n'importe quelle ligne de la liste ; sur l'ancre elle-même, seulement ce qui suit « : »
    const texte = j === debut ? l.split(':').slice(1).join(':') : l;
    const c = texte ? codeRubrique(texte) : null;
    if (c && !r.includes(c)) r.push(c);
    // « le bordereau des prix unitaires et le devis estimatif » : les deux pièces, dans l'ordre de la phrase
    if (c === 'BPU' && /devis/.test(texte) && !r.includes('DQE')) r.push('DQE');
    if (c === 'DQE' && /bordereau des prix/.test(texte) && !r.includes('BPU')) r.splice(r.indexOf('DQE') + (texte.indexOf('bordereau') < texte.indexOf('devis') ? 0 : 1), 0, 'BPU');
  }
  return r;
}

/** Ordre des pièces lu dans le DAO (listes vides si le DAO ne l'établit pas clairement). */
export function extraireOrdreDao(texte: string): OrdreDao {
  // Les cellules de tableau (« a | b ») et les énumérations sur une ligne (« … ; … ») deviennent une ligne chacune
  const lignes = texte.split(/\r?\n/).flatMap((l) => l.split(/\s*\|\s*|\s*;\s*|(?<=comprendra)\s*:\s*/)).map((l) => l.trim()).filter(Boolean);
  const chercher = (ancre: RegExp, stop: RegExp | null) => {
    let meilleur: string[] = [];
    lignes.forEach((l, i) => {
      if (!ancre.test(sansAccent(l)) || /\.{4,}\s*\d+\s*$/.test(l)) return;
      const liste = lireListe(lignes, i, stop);
      if (liste.length > meilleur.length) meilleur = liste;
    });
    return meilleur.length >= 2 ? meilleur : [];
  };
  // « La proposition technique » : remplacée par la liste des formulaires de proposition technique du DAO
  const i = lignes.findIndex((l, k) => /^formulaires? de proposition technique$/.test(sansAccent(l)) && (lignes[k + 1] ?? '').length < 80);
  const proposition: string[] = [];
  if (i >= 0) for (let k = i + 1; k < Math.min(lignes.length, i + 10); k++) {
    const c = lignes[k].length < 80 ? codeRubrique(lignes[k]) : null;
    if (!c) { if (/^autres?$/i.test(lignes[k])) continue; break; }
    if (!proposition.includes(c)) proposition.push(c);
  }
  const deplier = (l: string[]) => l.flatMap((c) => (c === 'PROPOSITION_TECHNIQUE' ? (proposition.length ? proposition : PROPOSITION_DEFAUT) : [c]))
    .filter((c, k, t) => t.indexOf(c) === k);
  const plat = sansAccent(texte);
  const mentions = FORMULAIRES_SELON_DAO.filter(([, r]) => r.test(plat)).map(([c]) => c);
  const technique = deplier(chercher(ANCRE_TECH, ANCRE_FIN));
  const financiere = deplier(chercher(ANCRE_FIN, ANCRE_TECH));
  if (technique.length || financiere.length) return { technique, financiere, mentions };
  // Liste unique pour toute l'offre : elle vaut pour les deux offres (seules les rubriques présentes sont réordonnées)
  const g = deplier(chercher(ANCRE_GENERALE, null));
  return { technique: g, financiere: g, mentions };
}

/**
 * Réordonne des éléments selon l'ordre du DAO : les éléments reconnus échangent leurs places entre eux
 * (dans l'ordre du DAO) ; les autres gardent leur place. Stable, sans perte.
 */
export function reordonnerSelonDao<T>(elements: T[], titre: (e: T) => string, ordre: string[]): T[] {
  if (!ordre.length) return elements;
  const rang = (e: T) => { const c = codeRubrique(titre(e)); const i = c ? ordre.indexOf(c) : -1; return i; };
  const places = elements.map((e, i) => ({ e, i, r: rang(e) }));
  const reconnus = places.filter((p) => p.r >= 0);
  const tries = [...reconnus].sort((a, b) => a.r - b.r || a.i - b.i);
  const r = [...elements];
  reconnus.forEach((p, k) => { r[p.i] = tries[k].e; });
  return r;
}

export const LIBELLES_RUBRIQUES: Record<string, string> = {
  RECU_ACHAT: 'Reçu d’achat du dossier', GARANTIE: 'Garantie de soumission', DECLARATION_GARANTIE: 'Déclaration de garantie de soumission',
  CERTIFICAT_VISITE: 'Certificat de visite de site', PROCURATION: 'Procuration', ACCORD_GROUPEMENT: 'Accord de groupement',
  ENGAGEMENT_DEONTOLOGIE: 'Lettre d’engagement et de déontologie', LETTRE_SOUMISSION: 'Lettre de soumission', MARCHES_RESILIES: 'Marchés résiliés',
  LITIGES: 'Litiges en cours', PLAN_CHARGE: 'Plan de charge', PROVENANCE_MATERIAUX: 'Provenance des matériaux', EMPLOI_EN_COURS: 'Emploi pour les marchés en cours', SOUS_TRAITANCE: 'Sous-traitance envisagée', BANQUES: 'Renseignements sur les banques',
  RENSEIGNEMENTS: 'Renseignements sur la société',
  QUALIFICATION: 'Formulaire de qualification', AUTORISATION_FABRICANT: 'Autorisation du fabricant', FICHES_TECHNIQUES: 'Fiches techniques',
  PIECES_ADMINISTRATIVES: 'Pièces administratives', PIECES_TECHNIQUES: 'Pièces techniques', PLANNING: 'Planning d’exécution', MOBILISATION: 'Programme de mobilisation', ORGANISATION_TRAVAUX: 'Organisation des travaux sur site', METHODOLOGIE_ESSS: 'Méthodologie ESSS', PERSONNEL: 'Personnel',
  MATERIEL: 'Matériel', METHODOLOGIE: 'Méthodologie', PLANS: 'Plans', PRESENTATION: 'Présentation de l’entreprise', DETERMINATION_PRIX: 'Détermination des prix',
  BPU: 'Bordereau des prix unitaires', DQE: 'Devis quantitatif et estimatif', PROFORMA: 'Facture pro forma', LISTE_FOURNITURES: 'Liste des fournitures',
};
