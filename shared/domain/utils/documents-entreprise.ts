// Documents rédigés par l'entreprise, générés à partir du DAO et des données : engagement de déontologie, procuration,
// méthodologie d'exécution (une section par chapitre du DQE) et planning d'exécution (Gantt calé sur le délai du DAO)
import type { Formulaire, DonneesFormulaire } from '@domain/utils/formulaires';
import { lotCourt } from '@domain/utils/formulaires';

const autorite = (d: DonneesFormulaire) => d.marche.autoriteContractante.replace(/\s+/g, ' ').trim();
const objet = (d: DonneesFormulaire) => d.marche.objetMarche.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '');

/** Lettre d'engagement à respecter le Code d'éthique et de déontologie en matière de commande publique. */
export function construireEngagement(d: DonneesFormulaire): Formulaire {
  const e = d.entreprise;
  return { titre: 'LETTRE D’ENGAGEMENT À RESPECTER LE CODE D’ÉTHIQUE ET DE DÉONTOLOGIE EN MATIÈRE DE COMMANDE PUBLIQUE', paragraphes: [
    `À l’attention de : la Personne Responsable de la Commande Publique de la ${autorite(d)}.`,
    `Je soussigné(e), ${e.signataireNom?.trim() || '[nom du signataire]'}, agissant en qualité de ${e.qualiteSignataire?.trim() || '[qualité]'} de ${e.raisonSociale}, soumissionnaire au dossier cité en référence, m’engage, au nom de l’entreprise, à respecter les dispositions du Code d’éthique et de déontologie en matière de commande publique, notamment à :`,
    '1. ne pas offrir, promettre ou accorder, directement ou par personne interposée, un avantage indu, pécuniaire ou autre, à toute personne intervenant dans la procédure de passation, de contrôle ou d’exécution du marché ;',
    '2. ne pas participer à une entente ou à une pratique anticoncurrentielle, ni à une collusion avec d’autres soumissionnaires ;',
    '3. fournir des informations et des pièces sincères et exactes, et ne pas produire de faux documents ;',
    '4. déclarer toute situation de conflit d’intérêts dont l’entreprise aurait connaissance ;',
    '5. respecter la confidentialité des informations reçues dans le cadre de la procédure ;',
    '6. exécuter le marché, s’il nous est attribué, dans le respect des règles de l’art, des délais et des obligations sociales, fiscales et environnementales.',
    'Je reconnais que tout manquement à ces engagements expose l’entreprise aux sanctions prévues par la réglementation de la commande publique, notamment le rejet de l’offre, la résiliation du marché et l’exclusion des procédures.',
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
