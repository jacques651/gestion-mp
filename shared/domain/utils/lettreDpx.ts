// Étape 2 · Lettre de soumission de l'offre, modèle « Demande de prix » (alinéas a à n des dossiers DGCMEF)
import { formaterMontant, nombreEnLettres } from '@domain/utils/nombreEnLettres';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « 02 septembre 2026, jour de mercredi » (calculé sans Intl : l'exécutable n'a pas les données françaises). */
export function dateAvecJour(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${dateEnFrancais(iso)}, jour de ${JOURS[d.getUTCDay()] ?? ''}`;
}

export interface DonneesLettreDpx {
  date: string; // AAAA-MM-JJ
  autorite: string;
  numeroDao: string;
  objet: string;
  lot: string | null;
  totalHT: number;
  totalTTC: number;
  rabais: string | null;
  soumissionnaire: string;
  signataire: string | null;
  qualite: string | null;
  additifs: string | null;
}

export interface LettreDpx { titre: string; date: string; attention: string; reference: string; introduction: string; alineas: { lettre: string; texte: string; gras?: string[] }[]; signature: { libelle: string; valeur: string }[] }

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function construireLettreDpx(d: DonneesLettreDpx): LettreDpx {
  const ht = `${majuscule(nombreEnLettres(d.totalHT).toLowerCase())} (${formaterMontant(d.totalHT)}) F CFA HT`;
  const ttc = `${majuscule(nombreEnLettres(d.totalTTC).toLowerCase())} (${formaterMontant(d.totalTTC)}) FRANCS CFA TTC`;
  const travaux = `${d.objet.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '')}${d.lot ? ` · ${d.lot}` : ''}`;
  return {
    titre: 'LETTRE DE SOUMISSION DE L’OFFRE',
    date: `Date : ${dateEnFrancais(d.date)}`,
    attention: `À l’attention de : la Personne Responsable de la Commande Publique de la ${d.autorite.replace(/\s+/g, ' ').trim()}.`,
    // « DPX N°2026-004/… » → « 2026-004/… »
    reference: `ADP : N° ${d.numeroDao.replace(/\s+/g, ' ').trim().replace(/^(DPX|AOO|AOR|AOI|DAO)?\s*N\s*[°º]?\s*/i, '')}`,
    introduction: 'Nous, les soussignés attestons que :',
    alineas: [
      { lettre: 'a', texte: `Nous avons examiné le Dossier de demande de prix, y compris l’additif/ les additifs No. : ${d.additifs?.trim() || 'NÉANT'} et n’avons aucune réserve à leur égard ;` },
      { lettre: 'b', texte: `Nous nous engageons à exécuter et achever conformément au Dossier de demande de prix et aux Cahier des Clauses techniques et plans, les Travaux ci-après : ${travaux}.`, gras: [travaux] },
      { lettre: 'c', texte: `Le prix total de notre offre, hors rabais et HT offerts à l’alinéa (d) ci-après est de : ${ht}. En TTC de : ${ttc}.`, gras: [ht, ttc] },
      { lettre: 'd', texte: `Les rabais offerts et les modalités d’application desdits rabais sont les suivants : ${d.rabais?.trim() || 'NÉANT'}.` },
      { lettre: 'e', texte: 'Notre offre demeurera valide pendant la période requise à la clause 14 des Instructions aux Candidats à compter de la date limite fixée pour la remise des offres à la clause 16 des Instructions aux Candidats ; cette offre continuera de nous engager et pourra être acceptée à tout moment avant l’expiration de cette période ;' },
      { lettre: 'f', texte: 'Si notre offre est acceptée, nous nous engageons à obtenir une garantie de bonne exécution du Marché conformément au CCAG ;' },
      { lettre: 'g', texte: 'Notre candidature, ainsi que tous sous-traitants ou fournisseurs intervenant en rapport avec une quelconque partie du Marché, ne tombent pas sous les conditions d’exclusion des clauses 3.4 des Instructions aux Candidats.' },
      { lettre: 'h', texte: 'Nous ne nous trouvons pas dans une situation de conflit d’intérêt.' },
      { lettre: 'i', texte: 'Nous ne participons pas, en qualité de candidats ou de sous-traitant, à plus d’une offre dans le cadre de la présente demande de prix.' },
      { lettre: 'j', texte: 'Nous nous engageons à ne pas octroyer ou promettre d’octroyer à toute personne intervenant à quelque titre que ce soit dans la procédure de passation du marché un avantage indu, pécuniaire ou autre, directement ou par des intermédiaires, en vue d’obtenir le marché, et en général à respecter l’éthique et la déontologie dans les marchés publics et les délégations de service public.' },
      { lettre: 'k', texte: 'Nous nous engageons aussi à respecter toutes les autres obligations prévues par le Code d’éthique et de déontologie en matière de commande publique, comme prévu par l’engagement spécifiquement signé et joint à la présente lettre de soumission de l’offre.' },
      { lettre: 'l', texte: 'Il est entendu que la présente offre, et votre acceptation écrite de ladite offre figurant dans la notification d’attribution du Marché que vous nous adresserez tiendra lieu d’engagement ferme entre nous, jusqu’à ce qu’un marché formel soit établi et signé.' },
      { lettre: 'm', texte: 'Il est entendu par nous que vous n’êtes pas tenus d’accepter l’offre conforme évaluée la moins disante, ni l’une quelconque des offres que vous pouvez recevoir ;' },
      { lettre: 'n', texte: 'Nous vous rassurons de la sincérité des pièces insérées dans notre offre, notamment les garanties financières, les pièces administratives, les documents relatifs au personnel, au matériel, aux références techniques, aux capacités financières et tout autre document. Nous savons que la non-sincérité d’une des pièces entraîne le rejet de notre offre, sans préjudice des sanctions prévues par la réglementation.' },
    ],
    signature: [
      { libelle: 'Nom du Soumissionnaire', valeur: d.soumissionnaire },
      { libelle: 'Nom de la personne signataire de l’offre', valeur: d.signataire?.trim() || '·' },
      { libelle: 'En tant que', valeur: d.qualite?.trim() || '·' },
      { libelle: 'Signature', valeur: '' },
      { libelle: 'En date', valeur: `du ${dateAvecJour(d.date)}` },
    ],
  };
}
