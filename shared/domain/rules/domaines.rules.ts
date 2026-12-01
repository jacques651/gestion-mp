// Références classées par domaine : le domaine est déduit automatiquement de l'objet du marché
// (« groupe électrogène » → Groupes électrogènes, « kit solaire » → Énergie solaire…), puis modifiable.
const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Domaines, dans l'ordre de priorité de détection (le plus précis d'abord), avec leurs mots-clés (sans accents). */
export const DOMAINES: { code: string; libelle: string; motsCles: string[] }[] = [
  { code: 'GROUPES_ELECTROGENES', libelle: 'Groupes électrogènes', motsCles: ['groupe electrogene', 'groupes electrogenes', 'electrogene', 'generateur', 'kva'] },
  { code: 'SOLAIRE', libelle: 'Énergie solaire', motsCles: ['solaire', 'photovoltai', 'panneau', 'lampadaire', 'kit solaire', 'batterie solaire', 'onduleur solaire'] },
  { code: 'ELECTRICITE', libelle: 'Électricité et éclairage', motsCles: ['electrification', 'electricite', 'electrique', 'eclairage', 'cablage', 'reseau bt', 'reseau hta', 'transformateur', 'poste de transformation'] },
  { code: 'FROID_CLIM', libelle: 'Froid et climatisation', motsCles: ['climatis', 'climatiseur', 'split', 'froid', 'refrigera', 'congelateur', 'chambre froide'] },
  { code: 'INFORMATIQUE', libelle: 'Informatique et réseaux', motsCles: ['informatique', 'ordinateur', 'imprimante', 'serveur', 'logiciel', 'reseau informatique', 'cablage reseau', 'onduleur informatique', 'photocopieur', 'videoprojecteur', 'telecommunication', 'internet', 'fibre optique'] },
  { code: 'HYDRAULIQUE', libelle: 'Hydraulique et forages', motsCles: ['forage', 'puits', 'adduction', 'aep', 'chateau d eau', 'hydraulique', 'pompe', 'borne fontaine', 'barrage', 'irrigation', 'assainissement', 'latrine'] },
  { code: 'ROUTES_VRD', libelle: 'Routes et VRD', motsCles: ['route', 'piste', 'voirie', 'vrd', 'bitum', 'ouvrage de franchissement', 'dalot', 'pont', 'caniveau', 'pavage'] },
  { code: 'BATIMENT', libelle: 'Bâtiment et génie civil', motsCles: ['construction', 'rehabilitation', 'refection', 'batiment', 'salle de classe', 'csps', 'logement', 'cloture', 'genie civil', 'maconnerie', 'peinture', 'etancheite'] },
  { code: 'VEHICULES', libelle: 'Véhicules et engins', motsCles: ['vehicule', 'moto', 'camion', 'engin', 'pick-up', 'pick up', 'ambulance', 'tracteur', 'pneumatique'] },
  { code: 'MEDICAL', libelle: 'Équipements médicaux', motsCles: ['medical', 'medicaux', 'hopital', 'sante', 'laboratoire', 'consommable medical', 'medicament', 'lit d hospitalisation'] },
  { code: 'MOBILIER', libelle: 'Mobilier', motsCles: ['mobilier', 'table-banc', 'table banc', 'tables-bancs', 'chaise', 'armoire', 'bureau en bois', 'meuble'] },
  { code: 'FOURNITURES_BUREAU', libelle: 'Fournitures de bureau et scolaires', motsCles: ['fourniture de bureau', 'fournitures de bureau', 'fourniture scolaire', 'fournitures scolaires', 'papeterie', 'consommables informatiques', 'cahier', 'rame', 'toner', 'cartouche'] },
  { code: 'IMPRIMERIE', libelle: 'Imprimerie et édition', motsCles: ['impression', 'imprimerie', 'edition', 'reprographie', 'gadget', 'banderole', 'affiche'] },
  { code: 'VIVRES', libelle: 'Vivres et alimentation', motsCles: ['vivres', 'riz', 'huile', 'cantine', 'alimentaire', 'denree', 'restauration', 'pause-cafe', 'pause cafe'] },
  { code: 'AGRICULTURE', libelle: 'Agriculture et élevage', motsCles: ['agricole', 'semence', 'engrais', 'intrant', 'elevage', 'betail', 'phytosanitaire', 'maraich'] },
  { code: 'ENTRETIEN', libelle: 'Nettoyage, gardiennage et entretien', motsCles: ['nettoyage', 'gardiennage', 'entretien', 'maintenance', 'jardinage', 'desinsectisation', 'securite'] },
  { code: 'ETUDES', libelle: 'Études, conseil et formation', motsCles: ['etude', 'consultant', 'consultance', 'conseil', 'audit', 'formation', 'controle et surveillance', 'suivi-controle', 'assistance technique'] },
];
export const DOMAINE_AUTRE = { code: 'AUTRE', libelle: 'Autres' };

/** Domaine déduit de l'objet : celui dont un mot-clé apparaît, dans l'ordre de priorité ; AUTRE sinon. */
export function classerDomaine(objet: string): string {
  const t = ` ${sansAccent(objet).replace(/[’'`]/g, ' ').replace(/\s+/g, ' ')} `;
  return DOMAINES.find((d) => d.motsCles.some((m) => t.includes(m)))?.code ?? DOMAINE_AUTRE.code;
}

export const libelleDomaine = (code: string | null | undefined) => DOMAINES.find((d) => d.code === code)?.libelle ?? DOMAINE_AUTRE.libelle;
export const domaineConnu = (code: string) => code === DOMAINE_AUTRE.code || DOMAINES.some((d) => d.code === code);

/** Regroupe des références par domaine (domaines dans l'ordre de la liste, « Autres » à la fin). */
export function grouperParDomaine<T extends { domaine?: string | null }>(refs: T[]): { code: string; libelle: string; references: T[] }[] {
  return [...DOMAINES, DOMAINE_AUTRE]
    .map((d) => ({ code: d.code, libelle: d.libelle, references: refs.filter((r) => (r.domaine ?? DOMAINE_AUTRE.code) === d.code) }))
    .filter((g) => g.references.length);
}

/** Références d'abord du domaine du marché (les plus pertinentes), puis les autres ; ordre d'origine conservé dans chaque groupe. */
export function trierPourMarche<T extends { domaine?: string | null }>(refs: T[], objetMarche: string): T[] {
  const d = classerDomaine(objetMarche);
  return [...refs.filter((r) => r.domaine === d), ...refs.filter((r) => r.domaine !== d)];
}
