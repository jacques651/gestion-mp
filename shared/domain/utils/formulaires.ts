// Étape 3 · Formulaires de l'entreprise (modèles des dossiers AGRIDI) : contenu pur, sans mise en page
import { formulaireDepuisModele } from '@domain/utils/formulaires-dao';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';
import { formaterMontant } from '@domain/utils/nombreEnLettres';

export const CODES_FORMULAIRES = ['RENSEIGNEMENTS', 'QUALIFICATION', 'PERSONNEL', 'MARCHES_SIMILAIRES', 'PLAN_CHARGE', 'MARCHES_RESILIES', 'LITIGES', 'PROVENANCE_MATERIAUX', 'DECLARATION_GARANTIE', 'MATERIEL',
  // Dossier modèle · renseignements sur les qualifications : emploi en cours, sous-traitance, banques
  'EMPLOI_EN_COURS', 'SOUS_TRAITANCE', 'BANQUES'] as const;
export type CodeFormulaire = (typeof CODES_FORMULAIRES)[number];

/** Pièce de la checklist correspondant au formulaire (statut « NÉANT » repris dans le tableau). */
export const PIECE_DU_FORMULAIRE: Partial<Record<CodeFormulaire, string>> = {
  PLAN_CHARGE: 'PLAN_CHARGE', MARCHES_RESILIES: 'MARCHES_RESILIES', LITIGES: 'LITIGES', PROVENANCE_MATERIAUX: 'PROVENANCE_MATERIAUX',
};

export interface DonneesFormulaire {
  entreprise: {
    raisonSociale: string; adresse: string | null; telephone: string | null; email: string | null; ifu: string | null; rccm: string | null;
    anneeEnregistrement?: number | null; categorie?: string | null; promoteurNom?: string | null; promoteurSexe?: string | null;
    signataireNom?: string | null; qualiteSignataire: string | null; statutJeunePme?: boolean;
    comptesBancaires?: string | null; banqueCaution?: string | null;
    formeJuridique?: string | null; capitalSocial?: string | null; numeroCnss?: string | null; telephone2?: string | null; siteWeb?: string | null; domainesActivite?: string | null; boitePostale?: string | null;
  };
  marche: { numeroDao: string; objetMarche: string; autoriteContractante: string; lot: string | null; nomPrm: string | null };
  lieu: string;
  date: string; // AAAA-MM-JJ
  personnel: { poste: string; nom: string }[];
  similaires: { reference: string; objet: string; montant: number; annee: number; client: string }[];
  /** Codes de la checklist déclarés « NÉANT » */
  neant: string[];
  /** Étape 4 · Matériel proposé (tableau du DAO rempli avec le parc) */
  materiel?: { description: string; quantite: number; ageEtat: string; appartenance: string; exige: string }[];
  /** Profil du DAO · titre et colonnes des formulaires-tableaux tels que le DAO les présente */
  colonnesDao?: { code: string; titre: string; colonnes: string[] }[];
  /** Profil du DAO · texte des formulaires dont le DAO fournit le modèle (repris tel quel) */
  modelesDao?: Record<string, string>;
  /** Champs entre crochets renseignés par l'utilisateur, par formulaire */
  saisiesDao?: Record<string, Record<string, string>>;
}

export interface Formulaire {
  titre: string;
  /** Paragraphes avant le tableau (puces « a) », texte libre) */
  paragraphes: string[];
  tableau?: { entetes: string[]; largeurs: number[]; lignes: string[][]; neant?: boolean };
  /** Paragraphes après le tableau */
  suite?: string[];
  /** Bloc de signature : le gérant par défaut ; une autre personne (expert, propriétaire) ; false : aucun (le texte le porte) */
  signataire?: { qualite: string; nom: string } | false;
  /** Sans la ligne « lieu et date » ni la référence du dossier en tête (attestations) */
  sansEnTete?: boolean;
}

/** « Lot 1 : Construction… » → « lot 1 » (référence du dossier). */
export const lotCourt = (lot: string | null) => lot?.match(/lot\s*\d+/i)?.[0].toLowerCase() ?? null;

/** Ligne de référence en tête de chaque formulaire : « Dossier demande de prix n° … pour les … (lot 1). » */
export function referenceDossier(m: DonneesFormulaire['marche']): string {
  const num = m.numeroDao.replace(/\s+/g, ' ').trim();
  const type = /^DPX/i.test(num) ? 'Dossier demande de prix' : /^AO/i.test(num) ? "Dossier d'appel d'offres" : 'Dossier';
  const ref = num.replace(/^(DPX|AOO|AOR|AOI|DAO)?\s*N\s*[°º]?\s*/i, '');
  const objet = m.objetMarche.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '');
  const lot = lotCourt(m.lot);
  return `${type} n° : ${ref} pour ${avecArticle(objet)}${lot ? ` (${lot})` : ''}.`;
}

/** « Travaux de… » → « les travaux de… », « Fourniture de… » → « la fourniture de… », « Acquisition… » → « l’acquisition… ». */
export function avecArticle(objet: string): string {
  const o = `${objet.charAt(0).toLowerCase()}${objet.slice(1)}`;
  if (/^(travaux|prestations|services|fournitures|études|etudes|achats|vivres|équipements|equipements|matériels|materiels)\b/i.test(o)) return `les ${o}`;
  if (/^[aeiouyéèêàâh]/i.test(o)) return `l’${o}`;
  if (/^(fourniture|construction|réalisation|realisation|réhabilitation|rehabilitation|maintenance|location|livraison|mise|confection|réfection|refection|surveillance|sélection|selection|gestion|formation|étude|etude|élaboration)\b/i.test(o)) return `la ${o}`;
  return `le ${o}`;
}

const ou = (v: string | null | undefined, defaut = '·') => (v && String(v).trim() ? String(v).trim() : defaut);

export function construireFormulaire(code: CodeFormulaire, d: DonneesFormulaire): Formulaire {
  // Le DAO fournit le modèle de ce formulaire : il est imprimé tel quel, jamais réécrit
  const modele = d.modelesDao?.[code];
  if (modele) return formulaireDepuisModele(modele, d, d.saisiesDao?.[code]);
  return selonDao(code, construireFormulaireType(code, d), d);
}

/**
 * Profil du DAO · le formulaire prend le titre et les colonnes du modèle du DAO. Les données sont gardées quand les colonnes
 * se correspondent en nombre ; sinon le tableau est rendu vide (à remplir) ou « NÉANT », sans jamais s'écarter du modèle.
 */
function selonDao(code: CodeFormulaire, f: Formulaire, d: DonneesFormulaire): Formulaire {
  const m = d.colonnesDao?.find((x) => x.code === code);
  if (!m || !f.tableau) return f;
  const t = f.tableau;
  const n = m.colonnes.length;
  const largeurs = m.colonnes.map(() => 1 / n);
  const memeForme = t.entetes.length === n;
  const lignes = t.neant ? [m.colonnes.map(() => 'NÉANT')] : memeForme ? t.lignes : [m.colonnes.map(() => ''), m.colonnes.map(() => '')];
  return { ...f, titre: m.titre.toUpperCase(), tableau: { entetes: m.colonnes, largeurs: memeForme ? t.largeurs : largeurs, lignes, neant: t.neant } };
}

function construireFormulaireType(code: CodeFormulaire, d: DonneesFormulaire): Formulaire {
  const e = d.entreprise;
  const neant = (piece: string) => d.neant.includes(piece);
  const tableauNeant = (entetes: string[], largeurs: number[], piece: string): Formulaire['tableau'] =>
    ({ entetes, largeurs, lignes: neant(piece) ? [entetes.map(() => 'NÉANT')] : [entetes.map(() => ''), entetes.map(() => '')], neant: neant(piece) });
  switch (code) {
    // DAO type (Section III) · Formulaire ELI – 1.1, rubriques et ordre du modèle
    case 'RENSEIGNEMENTS': {
      const representant = [ou(e.signataireNom), e.adresse ? `Adresse : ${e.adresse}` : null, e.telephone ? `Téléphone/Fax : ${[e.telephone, e.telephone2].filter((x) => x?.trim()).join(' / ')}` : null, e.email ? `Adresse électronique : ${e.email}` : null].filter(Boolean).join('\n');
      const coche = (oui: boolean, t: string) => `${oui ? '[X]' : '[ ]'} ${t}`;
      return { titre: 'FORMULAIRE ELI – 1.1 : FORMULAIRE DE RENSEIGNEMENTS SUR LE CANDIDAT', paragraphes: [], tableau: { entetes: ['Rubrique', 'Renseignement'], largeurs: [0.42, 0.58], lignes: [
        ['1. Nom du Soumissionnaire', e.raisonSociale],
        ['2. En cas de groupement, noms de tous les membres', 'Néant'],
        ['3. Pays où le Soumissionnaire est, ou sera légalement enregistré', 'Burkina Faso'],
        ['4. Année d’enregistrement du Soumissionnaire', ou(e.anneeEnregistrement ? String(e.anneeEnregistrement) : null)],
        // Fiche entreprise · boîte postale s'il y a lieu ; l'IFU et le RCCM restent repris pour identification
        ['5. Adresse officielle du Soumissionnaire dans le pays d’enregistrement', [e.adresse, e.boitePostale, e.rccm ? `RCCM N°${e.rccm}` : null, e.ifu ? `IFU ${e.ifu}` : null].filter(Boolean).join(' · ') || '·'],
        ['6. Renseignement sur le représentant dûment habilité du Soumissionnaire', representant],
        ['7. Catégorie de l’entreprise', ou(e.categorie, e.statutJeunePme ? 'Jeune PME' : 'Sans objet')],
        ['8. Renseignement sur le promoteur et le directeur de l’entreprise', [`Nom et prénom du promoteur : ${ou(e.promoteurNom)}`, `Nom et prénom du directeur : ${ou(e.signataireNom)}`, `Sexe du promoteur : ${ou(e.promoteurSexe)}`].join('\n')],
        ['9. Ci-joint copie des originaux des documents ci-après', [coche(false, 'Procuration du signataire de l’offre s’il y a lieu'), coche(!!e.rccm, 'Document d’enregistrement, d’inscription ou de constitution de la firme'),
          coche(false, 'En cas de groupement, lettre d’intention ou convention de groupement'), coche(!!e.statutJeunePme, 'Statut PME'), coche(false, 'Preuve de la situation de handicap'), coche(false, 'Copie légalisée d’un document d’identité du promoteur/directeur')].join('\n')],
      ] } };
    }
    case 'QUALIFICATION':
      return { titre: 'FORMULAIRE DE QUALIFICATION', paragraphes: [
        'Nous soussignés, certifions exactitude des informations ci-après, attestant que nous remplissons les conditions de qualifications requises pour exécuter le marché, fixées par l’autorité contractante, à savoir :',
        'a) Nous sommes dûment autorisés par le fabriquant ou le producteur des fournitures pour les fournir au Burkina Faso ;',
        'b) Nous sommes ou serons (si notre offre est acceptée) représenté par un agent équipé et en mesure de répondre aux besoins en matière d’entretien, de réparations des équipements et de fournitures des pièces détachées ;',
        'c) Nous remplissons les conditions de capacité technique, financière, personnels ainsi que du matériel demandé pour l’exécution des travaux.',
      ] };
    // DAO type · Formulaire PER-1 : liste et composition des équipes sur chantier
    case 'PERSONNEL':
      return { titre: 'FORMULAIRE PER-1 : LISTE ET COMPOSITION DES ÉQUIPES SUR CHANTIER', paragraphes: ['Expérience professionnelle des principaux membres de l’encadrement de l’entreprise.'],
        tableau: { entetes: ['N° de l’équipe', 'Tâche attribuée', 'Composition de l’équipe'], largeurs: [0.14, 0.36, 0.5],
          lignes: d.personnel.length ? d.personnel.map((p, i) => [String(i + 1), p.poste, p.nom]) : [['', 'À compléter', '']] } };
    case 'MARCHES_SIMILAIRES':
      return { titre: 'MARCHÉS SIMILAIRES EXÉCUTÉS', paragraphes: [], tableau: { entetes: ['N°', 'Référence du marché', 'Objet', 'Montant (F CFA)', 'Année', 'Maître d’ouvrage'], largeurs: [0.06, 0.2, 0.32, 0.14, 0.08, 0.2],
        lignes: d.similaires.length ? d.similaires.map((s, i) => [String(i + 1), s.reference, s.objet, formaterMontant(s.montant), String(s.annee), s.client]) : [['', 'NÉANT', '', '', '', '']] } };
    // DAO type · Formulaire MTC : colonnes du modèle
    case 'PLAN_CHARGE':
      return { titre: 'FORMULAIRE MTC : PLAN DE CHARGE DE L’ENTREPRISE ENTRE LA DATE DE REMISE DES OFFRES ET LES SIX MOIS SUIVANTS', paragraphes: [],
        tableau: tableauNeant(['N°', 'Nature des travaux*', 'Montant HT et référence du marché', 'Délai de réalisation (mois)', 'Date de démarrage', 'Date de fin', 'Taux d’exécution physique', 'Taux d’exécution financière', 'Autorité contractante / Bailleur', 'Observations'],
          [0.05, 0.15, 0.12, 0.08, 0.09, 0.09, 0.09, 0.09, 0.14, 0.1], 'PLAN_CHARGE'),
        suite: ['(*) : Titre du projet avec brève présentation des travaux en cours.'] };
    case 'MARCHES_RESILIES':
      return { titre: 'MARCHÉS RÉSILIÉS AU COURS DES DOUZE (12) DERNIERS MOIS', paragraphes: [],
        tableau: tableauNeant(['Objet du marché et pays', 'Adresse complète', 'Tous types de marchés, année de résiliation, motifs', 'Montant du marché'], [0.3, 0.2, 0.3, 0.2], 'MARCHES_RESILIES') };
    case 'LITIGES':
      return { titre: 'RENSEIGNEMENTS SUR LES LITIGES EN COURS IMPLIQUANT L’ENTREPRISE', paragraphes: [],
        tableau: tableauNeant(['Autre(s) partie(s)', 'Cause du litige', 'Montant impliqué'], [0.34, 0.33, 0.33], 'LITIGES') };
    case 'PROVENANCE_MATERIAUX':
      return { titre: 'FICHE DE PROVENANCE DES MATÉRIAUX À METTRE EN ŒUVRE', paragraphes: [], tableau: { entetes: ['Type de matériaux', 'Origine du matériau', 'Localisation de l’emprunt ou du stock', 'Distance du chantier', 'Conditions de stockage'], largeurs: [0.2, 0.2, 0.22, 0.18, 0.2],
        lignes: [['Les types de matériaux à utiliser pour l’exécution du marché seront d’origine nationale (Burkina Faso)', '', '', '', '']], neant: true } };
    case 'MATERIEL':
      return { titre: 'FORMULAIRE MAT : LISTE DU MATÉRIEL ET DE L’OUTILLAGE MIS EN PLACE SUR LE CHANTIER', paragraphes: [], tableau: { entetes: ['N° ou identification', 'Description (type, capacité)', 'Quantité', 'Âge et état', 'Appartenance (location ou en propriété)'], largeurs: [0.07, 0.4, 0.11, 0.2, 0.22],
        lignes: d.materiel?.length ? d.materiel.map((x, i) => [String(i + 1), x.description === 'À compléter' ? `À compléter (exigé : ${x.exige})` : x.description, x.quantite ? String(x.quantite) : '', x.ageEtat, x.appartenance]) : [['', 'À compléter', '', '', '']] } };
    case 'EMPLOI_EN_COURS':
      return { titre: 'TABLEAU PRÉSENTANT L’EMPLOI DU PERSONNEL ET DU MATÉRIEL POUR LES MARCHÉS EN COURS D’EXÉCUTION', paragraphes: [],
        tableau: { entetes: ['Marché en cours d’exécution et pays', 'Personnels employés', 'Matériels employés', 'Délai', 'Début d’intervention', 'Fin d’intervention', 'Montant du marché'],
          largeurs: [0.22, 0.14, 0.14, 0.1, 0.13, 0.13, 0.14], lignes: [['NÉANT']], neant: true } };
    case 'SOUS_TRAITANCE':
      return { titre: 'CONTRATS DE SOUS-TRAITANCE ENVISAGÉS ET ENTREPRISES PROPOSÉES', paragraphes: [],
        tableau: { entetes: ['Tranche des travaux', 'Montant du contrat de sous-traitance', 'Sous-traitant (nom et adresse)', 'Expérience en matière de travaux similaires'], largeurs: [0.25, 0.2, 0.3, 0.25], lignes: [['NÉANT']], neant: true } };
    case 'BANQUES': {
      // Comptes saisis dans la fiche de l'entreprise (un par ligne), et banque des cautions
      const comptes = (e.comptesBancaires ?? '').split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
      return { titre: 'RENSEIGNEMENTS SUR LES BANQUES', paragraphes: [], tableau: { entetes: ['N°', 'Banque et numéro de compte'], largeurs: [0.1, 0.9],
        lignes: comptes.length ? comptes.map((c, i) => [String(i + 1), c]) : [['', 'À compléter (Fiche de l’entreprise, étape Banque)']] },
      suite: e.banqueCaution?.trim() ? [`Banque émettrice des cautions : ${e.banqueCaution.trim()}.`] : [] };
    }
    case 'DECLARATION_GARANTIE':
      return { titre: 'FORMULAIRE DE DÉCLARATION DE GARANTIE DE SOUMISSION', paragraphes: [
        // DAO type · « À l’attention de [nom et adresse de l’Autorité contractante] »
        `À l’attention de : ${d.marche.nomPrm?.trim() ? `${d.marche.nomPrm.trim()}, ` : ''}Personne Responsable de la Commande Publique de la ${d.marche.autoriteContractante.replace(/\s+/g, ' ').trim()}.`,
        'Nous soussignés, déclarons que :',
        '1. Nous reconnaissons que les offres doivent être accompagnées d’une déclaration de garantie de l’offre.',
        '2. Nous acceptons que nous fassions l’objet d’une suspension du droit de participer à tout appel d’offres en vue d’obtenir un marché de la part de l’Autorité de régulation de la commande publique pour une période de deux années à compter du délai de soumission des offres techniques, si nous n’exécutons pas une des obligations auxquelles nous sommes tenus en vertu de l’Offre, à savoir : a) si nous retirons l’Offre pendant la période de validité que nous avons spécifiée dans le formulaire d’offre ; ou b) si nous étant vu notifier l’acceptation de l’Offre par l’autorité contractante pendant la période de validité, nous (i) ne signons pas le Marché ; ou (ii) ne fournissons pas la garantie de bonne exécution, si nous sommes tenus de le faire ainsi qu’il est prévu dans les Instructions aux candidats.',
        '3. La présente garantie expirera si le marché ne nous est pas attribué, à la première des dates suivantes : (i) lorsque nous recevons copie de votre notification du nom du soumissionnaire retenu, ou (ii) vingt-huit (28) jours suivant l’expiration de notre Offre.',
      ] };
  }
}

/** Ligne de date en haut à droite : « Ouagadougou, le 5 septembre 2026 ». */
export const lieuEtDate = (lieu: string, date: string) => `${lieu}, le ${dateEnFrancais(date)}`;
