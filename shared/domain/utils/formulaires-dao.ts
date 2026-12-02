// Formulaires de la Section III repris du DAO du dossier (ELI-1.1, déclaration de garantie, engagement éthique…) :
// le texte du modèle est imprimé tel quel ; seuls les champs entre crochets et les blancs « ____ » sont remplis.
// Règle : un document dont le DAO fournit le modèle n'est jamais rédigé par l'application.
import type { DonneesFormulaire, Formulaire } from '@domain/utils/formulaires';
import { champsModele, rendreLettreDao } from '@domain/utils/lettre-modele-dao';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'");

/** Formulaires à texte dont le DAO type fournit un modèle (titre de début). */
export const MODELES_FORMULAIRES: [string, RegExp][] = [
  ['RENSEIGNEMENTS', /^formulaire eli\s*[–-]\s*1\.1$/],
  ['DECLARATION_GARANTIE', /^formulaire de declaration de garantie de soumission/],
  ['ENGAGEMENT_DEONTOLOGIE', /^modele d'engagement a respecter le code d'ethique/],
];

/** Texte de chaque modèle trouvé dans le DAO (du titre jusqu'au formulaire suivant ; le sommaire est ignoré). */
export function extraireModelesFormulaires(texte: string): Record<string, string> {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const r: Record<string, string> = {};
  for (const [code, debut] of MODELES_FORMULAIRES) {
    const i = lignes.findIndex((l) => debut.test(sansAccent(l)) && !/\d+\s*$/.test(l.replace(/1\.1$/, '')));
    if (i < 0) continue;
    const corps: string[] = [lignes[i]];
    for (let k = i + 1; k < Math.min(lignes.length, i + 60); k++) {
      if (k > i + 1 && /^(formulaire|mod[eè]les?\s+d|section\s+[ivx]+|annexe)\b/i.test(lignes[k])) break;
      corps.push(lignes[k]);
    }
    if (corps.length > 2) r[code] = corps.join('\n');
  }
  return r;
}

/** Valeur d'un champ entre crochets d'un formulaire, d'après la fiche de l'entreprise et le marché (vide si inconnue). */
export function proposerValeurFormulaire(champ: string, d: DonneesFormulaire): string {
  const c = sansAccent(champ);
  const e = d.entreprise;
  if (/^cocher|signature\b/.test(c) && !/date/.test(c)) return '';
  if (/date de signature|date \(jour, mois, annee\)|^inserer la date|^insérer date|inserer date/.test(c)) return dateEnFrancais(d.date);
  if (/membres? du groupement|chaque membre/.test(c)) return 'Néant';
  if (/pays/.test(c)) return 'Burkina Faso';
  if (/annee d'enregistrement/.test(c)) return e.anneeEnregistrement ? String(e.anneeEnregistrement) : '';
  if (/telephone|fax|fac-simile/.test(c)) return [e.telephone, e.telephone2].filter((x) => x?.trim()).join(' / ');
  if (/adresse electronique|e-mail/.test(c)) return e.email ?? '';
  if (/adresse (legale|du representant)/.test(c)) return [e.adresse, e.boitePostale].filter((x) => x?.trim()).join(', ');
  if (/nom du representant|nom et prenom\b|personne signataire/.test(c)) return e.signataireNom ?? '';
  if (/capacite du signataire|qualite du signataire/.test(c)) return e.qualiteSignataire ?? '';
  if (/statut de la pme/.test(c)) return e.categorie?.trim() || (e.statutJeunePme ? 'Petite entreprise (jeune PME)' : 'Sans objet');
  if (/nom du promoteur/.test(c)) return e.promoteurNom ?? '';
  if (/nom du directeur/.test(c)) return e.signataireNom ?? '';
  if (/sexe du promoteur/.test(c)) return e.promoteurSexe ?? '';
  if (/situation du promoteur|handicap/.test(c)) return 'Néant';
  if (/autorite contractante/.test(c)) return d.marche.autoriteContractante.replace(/\s+/g, ' ').trim();
  if (/references de la procedure|avis de demande de prix|avis d'appel d'offres|objet de l'avis/.test(c)) return d.marche.numeroDao.replace(/\s+/g, ' ').trim();
  if (/nom (complet )?du (soumissionnaire|candidat)/.test(c)) return e.raisonSociale;
  return '';
}

/** Formulaire imprimé au modèle du DAO : titre (premières lignes) puis le texte, blancs « Fait à ___, le ___ » remplis. */
/** Champs entre crochets du modèle : valeur saisie par l'utilisateur, sinon proposée d'après la fiche et le marché. */
export function champsFormulaireDao(modele: string, d: DonneesFormulaire, saisies: Record<string, string> = {}): { champ: string; valeur: string; propose: string }[] {
  return champsModele(modele).map((champ) => { const propose = proposerValeurFormulaire(champ, d); return { champ, propose, valeur: saisies[champ] ?? propose }; });
}

export function formulaireDepuisModele(modele: string, d: DonneesFormulaire, saisies: Record<string, string> = {}): Formulaire {
  const valeurs = Object.fromEntries(champsFormulaireDao(modele, d, saisies).map((c) => [c.champ, c.valeur]).filter(([, v]) => v));
  const rendu = rendreLettreDao(modele, { valeurs, exclus: [] }).map((p) => p.texte);
  const e = d.entreprise;
  const date = dateEnFrancais(d.date);
  const remplir = (t: string) => t
    .replace(/Fait à\s*_{3,}\s*,?\s*le\s*_{3,}/i, `Fait à ${d.lieu}, le ${date}`)
    .replace(/(Nom et prénom\s*\(?s?\)?\s*:)\s*_{3,}/i, `$1 ${e.signataireNom ?? ''}`)
    .replace(/(Entreprise représentée\s*:)\s*_{3,}/i, `$1 ${e.raisonSociale}`);
  const [titre, ...reste] = rendu;
  // Sous-titre court du modèle (« Formulaire de renseignements sur le Candidat ») rattaché au titre
  const sousTitre = reste[0] && reste[0].length < 90 && !/[:\[]/.test(reste[0]) ? reste.shift() : null;
  return { titre: [titre, sousTitre].filter(Boolean).join(' : ').toUpperCase(), sansEnTete: true, signataire: false, paragraphes: reste.map(remplir) };
}
