// Documents rédigés par l'entreprise, générés à partir du DAO et des données : engagement de déontologie, procuration,
// méthodologie d'exécution (une section par chapitre du DQE) et planning d'exécution (Gantt calé sur le délai du DAO)
import { formulaireDepuisModele } from '@domain/utils/formulaires-dao';
import type { Formulaire, DonneesFormulaire } from '@domain/utils/formulaires';
import { lotCourt } from '@domain/utils/formulaires';

const autorite = (d: DonneesFormulaire) => d.marche.autoriteContractante.replace(/\s+/g, ' ').trim();
const objet = (d: DonneesFormulaire) => d.marche.objetMarche.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '');

/** Lettre d'engagement à respecter le Code d'éthique et de déontologie en matière de commande publique. */
export function construireEngagement(d: DonneesFormulaire): Formulaire {
  if (d.modelesDao?.ENGAGEMENT_DEONTOLOGIE) return formulaireDepuisModele(d.modelesDao.ENGAGEMENT_DEONTOLOGIE, d, d.saisiesDao?.ENGAGEMENT_DEONTOLOGIE);
  // DAO type (Section III) · Modèle d'engagement à respecter le Code d'éthique et de déontologie : texte repris tel quel
  const e = d.entreprise;
  return { titre: 'ENGAGEMENT À RESPECTER LE CODE D’ÉTHIQUE ET DE DÉONTOLOGIE EN MATIÈRE DE COMMANDE PUBLIQUE', paragraphes: [
    `A : la Personne Responsable de la Commande Publique de la ${autorite(d)}`,
    `Madame/Monsieur, Je soussigné(e), ${e.signataireNom?.trim() || '[nom et prénom]'}, agissant en qualité de ${(e.qualiteSignataire?.trim() || '[qualité]').replace(/^(le|la|l['’])\s*/i, '')} de ${e.raisonSociale}, déclare avoir pris connaissance et compris le sens et la portée des dispositions du code d'éthique et de déontologie en matière de commande publique adopté par le décret n° 2024-1600/PRES/PM/MEF du 18 décembre 2024 portant code d'éthique et de déontologie de la commande publique.`,
    'Dans cet esprit, je m’engage à respecter toutes mes obligations dans le cadre de la présente procédure de commande publique et, en particulier, je m’engage formellement à :',
    '- ne pas promettre, offrir ou accorder, directement ou indirectement, un avantage indu de toute nature en faveur d’une personne ou entité publique ou privée, afin qu’elle accomplisse ou s’abstienne d’accomplir un acte dans l’exercice de ses fonctions officielles ;',
    '- ne pas commettre de manœuvre déloyale par action ou par omission, destinée à tromper délibérément l’autorité contractante, à lui dissimuler intentionnellement des éléments, à surprendre ou vicier son consentement ou à lui faire contourner des obligations légales et/ou violer ses règles internes afin d’obtenir un bénéfice illégitime ;',
    '- ne pas commettre d’acte susceptible d’influencer le processus de passation de la commande publique et, notamment, aucune pratique anticoncurrentielle ayant pour objet ou pour effet d’empêcher, de limiter l’accès à la commande publique ou le libre exercice de la concurrence par d’autres entreprises ;',
    '- respecter et faire respecter par l’ensemble des sous-traitants, les normes sociales reconnues par la communauté internationale parmi lesquelles figurent les conventions fondamentales de l’Organisation internationale du travail (OIT), en cohérence avec les lois et règlements applicables au Burkina Faso. Il s’agit notamment de l’interdiction du travail forcé, des pires formes de travail, du travail des enfants, du respect des règles relatives au personnel minimum exigé, de la liberté syndicale et du droit de négociation collective, du principe de non-discrimination, des règles relatives au salaire minimum légal, du paiement régulier des salaires, des règles concernant la santé, la sécurité au travail et la sécurité sociale, des règles fixant la durée maximale du travail et la rémunération des heures supplémentaires ;',
    '- prévenir toute pratique d’exploitation, d’abus et de harcèlement sexuel, y compris par les sous-traitants ;',
    '- respecter et faire respecter par l’ensemble des sous-traitants les normes environnementales reconnues par la communauté internationale parmi lesquelles figurent les conventions internationales pour la protection de l’environnement, en cohérence avec les lois et règlements applicables au Burkina Faso ;',
    '- mettre en œuvre les mesures d’atténuation des risques de mauvaise gouvernance et mauvaises pratiques.',
    'Je sais qu’à titre de sanction, je peux être écarté de toute participation à la commande publique. Je sais aussi que ces sanctions disciplinaires sont sans préjudice des sanctions pénales et autres sanctions administratives prévues par la réglementation en vigueur.',
    'Veuillez agréer, Madame/Monsieur, l’assurance de ma considération distinguée.',
    `Nom et prénom(s) : ${e.signataireNom?.trim() || ''}`,
    `Entreprise représentée : ${e.raisonSociale}`,
  ] };
}

/** Procuration écrite : le gérant (mandant) habilite le mandataire à signer l'offre. */
export function construireProcuration(d: DonneesFormulaire & { mandataireNom?: string | null; mandataireQualite?: string | null }): Formulaire {
  const e = d.entreprise;
  const lot = lotCourt(d.marche.lot);
  return { titre: 'PROCURATION ÉCRITE', paragraphes: [
    `Je soussigné(e), ${e.signataireNom?.trim() || '[nom du gérant]'}, ${e.qualiteSignataire?.trim() || '[qualité]'} de ${e.raisonSociale}${e.ifu ? ` (IFU ${e.ifu})` : ''}${e.adresse ? `, ${e.adresse}` : ''},`,
    `donne par la présente pouvoir à ${d.mandataireNom?.trim() || '[nom du mandataire]'}${d.mandataireQualite?.trim() ? `, ${d.mandataireQualite.trim()}` : ''},`,
    `de signer, au nom et pour le compte de ${e.raisonSociale}, l’offre et tous les documents relatifs à la procédure ${d.marche.numeroDao.replace(/\s+/g, ' ').trim()} pour les ${objet(d).charAt(0).toLowerCase()}${objet(d).slice(1)}${lot ? ` (${lot})` : ''}, lancée par la ${autorite(d)}, de déposer l’offre, d’assister à l’ouverture des plis et de répondre à toute demande d’éclaircissement.`,
    'La présente procuration est valable pour la durée de la procédure de passation du marché et ne peut être transférée.',
    `Signature du mandataire, précédée de la mention « Bon pour acceptation » : ${d.mandataireNom?.trim() || ''}`,
  ] };
}

// ---------------------------------------------------------------------------------------------
// Planning d'exécution : phases ordonnées d'après l'intitulé des chapitres du DQE
// ---------------------------------------------------------------------------------------------

const PHASES: [number, RegExp, string][] = [
  [0, /install|pr[ée]paratoire|amen[ée]e|signal/i, 'Installation et travaux préparatoires'],
  [1, /terrass|fouille|implant|d[ée]capage|remblai/i, 'Terrassements'],
  [2, /fondation|infrastructure|b[ée]ton|gros\s*[œo]euvre|semelle/i, 'Fondations et béton armé'],
  [3, /ma[çc]onnerie|[ée]l[ée]vation|superstructure|enduit|agglo/i, 'Maçonnerie et élévations'],
  [4, /charpente|couverture|[ée]tanch|toiture|t[ôo]le/i, 'Charpente, couverture et étanchéité'],
  [5, /menuiserie|plomberie|sanitaire|assainissement|[ée]lectri|courant|ventilation|climatis|s[ée]curit[ée]|incendie|r[ée]seau/i, 'Corps d’état secondaires'],
  [6, /rev[êe]tement|carrel|peinture|badigeon|faux.?plafond|staff|vitrerie/i, 'Revêtements et finitions'],
  [7, /[ée]quipement|mobilier|plantation|arbre|environnement|social|mesures/i, 'Équipements et mesures environnementales'],
];

export interface TacheGantt { titre: string; debut: number; fin: number; phase: number }

/** Rang de phase d'un chapitre (ordre logique des travaux) ; corps d'état secondaires par défaut. */
export function phaseChapitre(titre: string): number {
  return PHASES.find(([, re]) => re.test(titre))?.[0] ?? 5;
}

/**
 * Tâches du planning : un chapitre par ligne, durée proportionnelle (racine carrée) au poids financier, phases enchaînées
 * avec chevauchement (une phase démarre aux 70 % de la précédente), chapitres d'une même phase en parallèle ;
 * le tout est mis à l'échelle du délai d'exécution, avec repli et réception sur les derniers jours.
 */
export function planifier(chapitres: { titre: string; montant: number }[], delaiJours: number): TacheGantt[] {
  if (!chapitres.length || !(delaiJours > 0)) return [];
  const total = chapitres.reduce((s, c) => s + Math.max(c.montant, 1), 0);
  const items = chapitres.map((c) => ({ ...c, phase: phaseChapitre(c.titre), poids: Math.sqrt(Math.max(c.montant, 1) / total) }));
  const rangs = [...new Set(items.map((i) => i.phase))].sort((a, b) => a - b);
  // Calendrier brut (unités arbitraires) : durée d'une phase = plus long chapitre de la phase
  const brut = new Map<number, { debut: number; duree: number }>();
  let debut = 0;
  let prec: { debut: number; duree: number } | null = null;
  for (const r of rangs) {
    const duree = Math.max(...items.filter((i) => i.phase === r).map((i) => i.poids));
    debut = prec ? prec.debut + prec.duree * 0.7 : 0;
    prec = { debut, duree };
    brut.set(r, prec);
  }
  const finBrute = Math.max(...[...brut.values()].map((b) => b.debut + b.duree));
  const reception = Math.max(2, Math.round(delaiJours * 0.05));
  const echelle = (delaiJours - reception) / finBrute;
  const taches: TacheGantt[] = items.map((i) => {
    const b = brut.get(i.phase)!;
    const d = Math.floor(b.debut * echelle);
    return { titre: i.titre, debut: d, fin: Math.max(d + 1, Math.round((b.debut + Math.max(i.poids, b.duree * 0.6)) * echelle)), phase: i.phase };
  });
  taches.push({ titre: 'Repli du chantier et réception provisoire', debut: delaiJours - reception, fin: delaiJours, phase: 8 });
  return taches;
}

/** Méthodologie d'exécution : organisation, puis une section par chapitre du DQE, personnel, matériel, qualité, HSE. */
export function construireMethodologie(d: DonneesFormulaire & { chapitres: string[]; delaiJours: number | null }): Formulaire {
  const e = d.entreprise;
  const paragraphes = [
    `1. COMPRÉHENSION DU PROJET`,
    `Le présent marché porte sur les ${objet(d).charAt(0).toLowerCase()}${objet(d).slice(1)}${d.marche.lot ? `, ${d.marche.lot}` : ''}, pour le compte de la ${autorite(d)}. ${e.raisonSociale} s’engage à exécuter les travaux conformément au dossier, aux plans, aux prescriptions techniques et aux règles de l’art${d.delaiJours ? `, dans un délai de ${d.delaiJours} jours` : ''}.`,
    `2. ORGANISATION DU CHANTIER`,
    'Dès la notification de l’ordre de service : installation du chantier (bureau, magasin, aire de stockage, clôture et panneau de chantier), implantation des ouvrages contradictoirement avec le contrôle, approvisionnement des matériaux et mobilisation du personnel et du matériel. Une réunion de chantier hebdomadaire est tenue avec le maître d’ouvrage et la mission de contrôle.',
    `3. MODE OPÉRATOIRE PAR NATURE DE TRAVAUX`,
    ...d.chapitres.map((c, i) => `3.${i + 1} ${c} : ${modeOperatoire(c)}`),
    `4. PERSONNEL AFFECTÉ`,
    d.personnel.length ? d.personnel.map((p) => `${p.poste} : ${p.nom}`).join(' ; ') + '.' : 'Personnel d’encadrement et ouvriers qualifiés selon le tableau du personnel proposé.',
    `5. MATÉRIEL AFFECTÉ`,
    d.materiel?.filter((m) => m.description !== 'À compléter').length ? d.materiel.filter((m) => m.description !== 'À compléter').map((m) => `${m.description} (${m.quantite})`).join(' ; ') + '.' : 'Matériel selon le tableau du matériel proposé.',
    `6. CONTRÔLE DE LA QUALITÉ`,
    'Réception des matériaux à l’arrivée sur le chantier (conformité aux spécifications), essais sur les bétons (affaissement au cône, éprouvettes), contrôle des dosages, des ferraillages avant coulage, des aplombs et des niveaux. Chaque étape fait l’objet d’une réception par la mission de contrôle avant la suivante.',
    `7. HYGIÈNE, SÉCURITÉ ET ENVIRONNEMENT`,
    'Port obligatoire des équipements de protection individuelle, balisage et signalisation du chantier, trousse de premiers secours, gestion des déchets et des déblais, arrosage contre la poussière, sensibilisation du personnel et des riverains, remise en état des lieux en fin de chantier.',
    `8. DÉLAI ET PLANNING`,
    d.delaiJours ? `Les travaux seront exécutés en ${d.delaiJours} jours, selon le planning d’exécution joint, les phases s’enchaînant avec chevauchement pour respecter le délai.` : 'Les travaux seront exécutés selon le planning d’exécution joint.',
  ];
  return { titre: 'MÉTHODOLOGIE D’EXÉCUTION', paragraphes };
}

/** Texte type du mode opératoire selon la nature du chapitre. */
function modeOperatoire(chapitre: string): string {
  switch (phaseChapitre(chapitre)) {
    case 0: return 'mise en place des installations de chantier, amenée du matériel, implantation générale et piquetage des ouvrages.';
    case 1: return 'décapage et nivellement de l’emprise, fouilles en rigoles et en puits aux cotes des plans, évacuation des déblais excédentaires, remblais compactés par couches successives.';
    case 2: return 'béton de propreté, mise en place des armatures contrôlées, coffrage, coulage et vibration du béton dosé selon les prescriptions, cure humide et décoffrage aux délais réglementaires.';
    case 3: return 'élévation des maçonneries en agglos de ciment hourdés au mortier dosé, chaînages et linteaux en béton armé, enduits intérieurs et extérieurs dressés à la règle.';
    case 4: return 'pose de la charpente traitée et fixée selon les plans, couverture en tôles avec recouvrements et fixations étanches, relevés d’étanchéité.';
    case 5: return 'fourniture et pose conformes aux plans et au descriptif, essais de fonctionnement (réseaux, appareillages, ouvrants) avant réception.';
    case 6: return 'préparation des supports, pose des revêtements et application des peintures en couches successives après séchage, nettoyage final.';
    default: return 'fourniture, livraison et mise en place conformément au descriptif, contrôle de conformité et réception par le maître d’ouvrage.';
  }
}

/** DAO type · Programme / calendrier de mobilisation du personnel et du matériel (formulaire de proposition technique). */
export function construireMobilisation(d: DonneesFormulaire, delaiJours: number | null): Formulaire {
  const duree = delaiJours ? `${delaiJours} jours (toute la durée des travaux)` : 'Toute la durée des travaux';
  const lignes = [
    ...d.personnel.map((p) => ['Personnel', `${p.poste} : ${p.nom}`, 'Dès la notification de l’ordre de service (J0)', duree]),
    ...(d.materiel ?? []).filter((m) => m.description && m.description !== 'À compléter').map((m) => ['Matériel', `${m.description}${m.quantite ? ` (${m.quantite})` : ''}`, 'Installation de chantier (J0 à J+7)', duree]),
  ];
  return { titre: 'PROGRAMME / CALENDRIER DE MOBILISATION DU PERSONNEL ET DU MATÉRIEL', paragraphes: [
    'Le personnel et le matériel ci-dessous seront mobilisés sur le chantier selon le calendrier suivant, à compter de l’ordre de service de démarrage des travaux.',
  ], tableau: { entetes: ['Moyen', 'Désignation', 'Date de mobilisation', 'Durée d’affectation'], largeurs: [0.12, 0.42, 0.24, 0.22], lignes: lignes.length ? lignes : [['', 'À compléter', '', '']] } };
}
