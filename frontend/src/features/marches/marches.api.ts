// Partie 8 · Client HTTP : marchés publics
import type { LettreGeneree, MarcheVue, NouveauMarcheData } from '@domain/entities';
import type { VerificationDossier } from '@domain/rules/secop.rules';
import { lireJson as lire } from '@frontend/lib/http';
import type { ArticleMercuriale, LigneOffreVue, NouvelleLigneData, PieceSecopVue } from '@domain/entities';
import type { ResultatVerificationPrix } from '@domain/rules/mercuriale.rules';
import { nettoyerNomFichier } from '@domain/utils/dossier';


export const getMarches = () => fetch('/api/marches').then((r) => lire<MarcheVue[]>(r));

export const creerMarche = (data: NouveauMarcheData) =>
  fetch('/api/marches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    .then((r) => lire<MarcheVue>(r));

export const verifierDossier = (marcheId: number) =>
  fetch(`/api/marches/${marcheId}/verifier-dossier`).then((r) => lire<VerificationDossier>(r));

// --- Partie 19.3 : détail du marché et lignes de l'offre ---

export interface DetailMarche {
  marche: MarcheVue;
  pieces: PieceSecopVue[];
  verification: VerificationDossier | null;
  lignes: LigneOffreVue[];
}

export const getMarche = (id: number) => fetch(`/api/marches/${id}`).then((r) => lire<DetailMarche>(r));

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const verifierLigne = (marcheId: number, d: Partial<NouvelleLigneData>, signal?: AbortSignal) =>
  fetch(`/api/marches/${marcheId}/lignes/verifier`, { ...json(d), signal })
    .then((r) => lire<ResultatVerificationPrix & { article: ArticleMercuriale | null }>(r));

export const ajouterLigne = (marcheId: number, d: NouvelleLigneData) =>
  fetch(`/api/marches/${marcheId}/lignes`, json(d)).then((r) => lire<LigneOffreVue>(r));

export const supprimerLigne = (marcheId: number, ligneId: number) =>
  fetch(`/api/marches/${marcheId}/lignes/${ligneId}`, { method: 'DELETE' }).then((r) => lire<void>(r));

export const getArticlesMercuriale = (epicentre: string) =>
  fetch(`/api/mercuriale/articles?epicentre=${encodeURIComponent(epicentre)}`).then((r) => lire<ArticleMercuriale[]>(r));

// --- Partie 5 : lettre de soumission du marché (PDF) ---
export interface OptionsLettre {
  validiteJours?: number;
  lieu?: string;
  estFinancementExterieur?: boolean;
  // Partie 5 · Signataire saisi dans le formulaire de la lettre
  signataireNom?: string;
  qualiteSignataire?: string;
  /** Étape 2 · Modèle de lettre (AUTO : demande de prix si le numéro commence par DPX), rabais et additifs */
  modele?: 'AUTO' | 'MANUEL' | 'DPX';
  rabais?: string;
  additifs?: string;
}

/** Paramètres communs à la lettre et au dossier complet. */
function parametres(o: OptionsLettre): string {
  const params = new URLSearchParams();
  if (o.validiteJours) params.set('validite', String(o.validiteJours));
  if (o.lieu) params.set('lieu', o.lieu);
  if (o.estFinancementExterieur) params.set('financementExterieur', '1');
  if (o.signataireNom?.trim()) params.set('signataire', o.signataireNom.trim());
  if (o.qualiteSignataire?.trim()) params.set('qualite', o.qualiteSignataire.trim());
  if (o.modele && o.modele !== 'AUTO') params.set('modele', o.modele);
  if (o.rabais?.trim()) params.set('rabais', o.rabais.trim());
  if (o.additifs?.trim()) params.set('additifs', o.additifs.trim());
  return params.toString();
}

/** Récupère un fichier protégé (jeton ajouté par l'intercepteur) et déclenche son enregistrement. */
async function telecharger(url: string, nomFichier: string): Promise<void> {
  const rep = await fetch(url);
  if (!rep.ok) await lire<never>(rep); // lance l'ErreurApi correspondante (licence, 400, 404…)
  const lienBlob = URL.createObjectURL(await rep.blob());
  const lien = Object.assign(document.createElement('a'), { href: lienBlob, download: nomFichier });
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(lienBlob), 1000);
}

/** Nom de fichier sûr à partir du numéro de DAO (même règle que le serveur). */
export { nettoyerNomFichier } from '@domain/utils/dossier';

/** Partie 5 du manuel · Lettre de soumission (PDF). */
export const telechargerLettreSoumission = (marcheId: number, numeroDao: string, o: OptionsLettre = {}) =>
  telecharger(`/api/marches/${marcheId}/lettre-soumission?${parametres(o)}`, `lettre-soumission-${nettoyerNomFichier(numeroDao)}.pdf`);

/** Partie 10 du manuel (Checklist) · Dossier complet, enveloppes A, B, C (ZIP). */
export const telechargerDossierComplet = (marcheId: number, numeroDao: string, o: OptionsLettre = {}) =>
  telecharger(`/api/marches/${marcheId}/dossier-complet?${parametres(o)}`, `dossier-soumission-${nettoyerNomFichier(numeroDao)}.zip`);

/** Partie 6.3 du manuel · Rabais uniforme sur toutes les lignes du DQE d'un marché. */
export const appliquerRabaisMarche = (marcheId: number, rabaisPct: number) =>
  fetch(`/api/marches/${marcheId}/lignes/rabais`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rabaisPct }) })
    .then((r) => lire<LigneOffreVue[]>(r));

/** Partie 5 · Lettres de soumission générées par l'entreprise (journal). */
export const listerLettresGenerees = () => fetch('/api/lettres-generees').then((r) => lire<LettreGeneree[]>(r));

// Partie 6 · Paramètres de prix du marché (mercuriale ou prix libres, enveloppe prévisionnelle, coefficients OAB)
export const majParametresMarche = (marcheId: number, d: import('@domain/entities').ParametresMarcheData) =>
  fetch(`/api/marches/${marcheId}/parametres`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
    .then((r) => lire<MarcheVue>(r));

// Partie 7 · Modification d'une ligne du DQE
export const modifierLigne = (marcheId: number, ligneId: number, d: Partial<NouvelleLigneData>) =>
  fetch(`/api/marches/${marcheId}/lignes/${ligneId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
    .then((r) => lire<LigneOffreVue>(r));

// Étape 2 · DQE et BPU au format des dossiers réels (PDF)
export const telechargerOffrePdf = (marcheId: number, type: 'dqe' | 'bpu', numeroDao: string, o: OptionsLettre = {}) =>
  telecharger(`/api/marches/${marcheId}/${type}.pdf?${parametres(o)}`, `${type === 'dqe' ? 'DQE' : 'BPU'}-${nettoyerNomFichier(numeroDao)}.pdf`);
