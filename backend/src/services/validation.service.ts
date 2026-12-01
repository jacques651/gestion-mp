// Lot 4 · Équipe de l'entreprise et circuit de validation des dossiers (2 ou 3 niveaux, personnes distinctes)
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { circuitsValidation, marches, utilisateurs, validateurs, validations } from '@backend/db/schema';
import { hasherMotDePasse } from '@backend/services/securite.service';
import { cycleCourant, droitsValidation, type Decision, type DroitsValidation, type EtapeHistorique, type EtatValidation } from '@domain/rules/validation.rules';

export class ErreurValidation extends Error { constructor(message: string, public statut: number) { super(message); } }

// --- Équipe ---

export interface Membre { id: number; nom: string | null; email: string; gestionnaire: boolean; doitChangerMotDePasse: boolean }

/** Membres de l'entreprise ; le gestionnaire est le premier compte créé pour elle. */
export async function listerEquipe(entrepriseId: number): Promise<Membre[]> {
  const l = await db.select().from(utilisateurs).where(eq(utilisateurs.entrepriseId, entrepriseId)).orderBy(asc(utilisateurs.id));
  return l.map((u, i) => ({ id: u.id, nom: u.nom, email: u.email, gestionnaire: i === 0, doitChangerMotDePasse: u.doitChangerMotDePasse }));
}
export async function estGestionnaire(userId: number, entrepriseId: number): Promise<boolean> {
  return (await listerEquipe(entrepriseId))[0]?.id === userId;
}

/** Ajoute un collègue (mot de passe provisoire, à changer à la première connexion). */
export async function ajouterMembre(entrepriseId: number, d: { nom: string; email: string; motDePasse: string }): Promise<Membre[]> {
  const email = d.email.trim().toLowerCase();
  const [deja] = await db.select({ id: utilisateurs.id }).from(utilisateurs).where(eq(utilisateurs.email, email));
  if (deja) throw new ErreurValidation('Un compte existe déjà avec cet email.', 409);
  await db.insert(utilisateurs).values({ email, nom: d.nom.trim(), motDePasseHache: await hasherMotDePasse(d.motDePasse), role: 'SOUMISSIONNAIRE', entrepriseId, doitChangerMotDePasse: true });
  return listerEquipe(entrepriseId);
}

// --- Circuit ---

export interface Circuit { niveaux: number; validateurs: Record<number, number[]> }

export async function getCircuit(entrepriseId: number): Promise<Circuit> {
  const [c] = await db.select().from(circuitsValidation).where(eq(circuitsValidation.entrepriseId, entrepriseId));
  const v = await db.select().from(validateurs).where(eq(validateurs.entrepriseId, entrepriseId));
  const r: Record<number, number[]> = { 1: [], 2: [], 3: [] };
  for (const x of v) r[x.niveau]?.push(x.utilisateurId);
  return { niveaux: c?.niveaux ?? 0, validateurs: r };
}

/** Règles : 0 (désactivé), 2 ou 3 niveaux ; au moins un validateur par niveau, membre de l'entreprise. */
export async function enregistrerCircuit(entrepriseId: number, c: Circuit): Promise<Circuit> {
  if (![0, 2, 3].includes(c.niveaux)) throw new ErreurValidation('Choisissez 2 ou 3 niveaux de validation.', 400);
  const membres = new Set((await listerEquipe(entrepriseId)).map((m) => m.id));
  for (let n = 1; n <= c.niveaux; n++) {
    const ids = c.validateurs?.[n] ?? [];
    if (!ids.length) throw new ErreurValidation(`Désignez au moins un validateur pour le niveau ${n}.`, 400);
    if (ids.some((id) => !membres.has(id))) throw new ErreurValidation('Un validateur ne fait pas partie de l’entreprise.', 400);
  }
  await db.insert(circuitsValidation).values({ entrepriseId, niveaux: c.niveaux }).onConflictDoUpdate({ target: circuitsValidation.entrepriseId, set: { niveaux: c.niveaux } });
  await db.delete(validateurs).where(eq(validateurs.entrepriseId, entrepriseId));
  const lignes = Array.from({ length: c.niveaux }, (_, i) => i + 1).flatMap((n) => [...new Set(c.validateurs[n])].map((utilisateurId) => ({ entrepriseId, niveau: n, utilisateurId })));
  if (lignes.length) await db.insert(validateurs).values(lignes);
  return getCircuit(entrepriseId);
}

// --- Dossier ---

export interface EtatDossierValidation extends DroitsValidation {
  etat: EtatValidation; niveau: number; niveaux: number; historique: EtapeHistorique[];
  /** Noms des validateurs attendus au niveau en cours */
  attendus: string[];
}

async function historique(marcheId: number): Promise<EtapeHistorique[]> {
  const l = await db.select({ v: validations, nom: utilisateurs.nom }).from(validations).leftJoin(utilisateurs, eq(validations.utilisateurId, utilisateurs.id))
    .where(eq(validations.marcheId, marcheId)).orderBy(asc(validations.id));
  return l.map(({ v, nom }) => ({ niveau: v.niveau, utilisateurId: v.utilisateurId, nom, decision: v.decision as Decision, commentaire: v.commentaire, creeLe: v.creeLe.toISOString() }));
}

export async function etatValidation(marcheId: number, entrepriseId: number, utilisateurId: number): Promise<EtatDossierValidation | null> {
  const [m] = await db.select({ etat: marches.etatValidation, niveau: marches.niveauValidation }).from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  if (!m) return null;
  const c = await getCircuit(entrepriseId);
  const h = await historique(marcheId);
  const etat = m.etat as EtatValidation;
  const attendusIds = etat === 'EN_VALIDATION' ? c.validateurs[m.niveau] ?? [] : [];
  const equipe = await listerEquipe(entrepriseId);
  return { etat, niveau: m.niveau, niveaux: c.niveaux, historique: h, attendus: equipe.filter((x) => attendusIds.includes(x.id)).map((x) => x.nom ?? x.email),
    ...droitsValidation({ etat, niveau: m.niveau, niveaux: c.niveaux, utilisateurId, validateursNiveau: attendusIds, cycle: cycleCourant(h) }) };
}

/** Soumettre, valider (passe au niveau suivant ou termine) ou renvoyer au montage (commentaire obligatoire). */
export async function decider(marcheId: number, entrepriseId: number, utilisateurId: number, decision: Decision, commentaire: string | null): Promise<EtatDossierValidation> {
  const e = await etatValidation(marcheId, entrepriseId, utilisateurId);
  if (!e) throw new ErreurValidation('Marché introuvable.', 404);
  const note = commentaire?.replace(/\s+/g, ' ').trim().slice(0, 1000) || null;
  if (decision === 'SOUMIS' && !e.peutSoumettre) throw new ErreurValidation(e.raison ?? 'Soumission impossible.', 409);
  if (decision === 'VALIDE' && !e.peutValider) throw new ErreurValidation(e.raison ?? 'Validation impossible.', 403);
  if (decision === 'RENVOYE') {
    if (!e.peutRenvoyer) throw new ErreurValidation(e.raison ?? 'Renvoi impossible.', 403);
    if (!note || note.length < 3) throw new ErreurValidation('Indiquez au monteur ce qu’il faut corriger (commentaire obligatoire).', 400);
  }
  const niveau = decision === 'SOUMIS' ? 0 : e.niveau;
  await db.insert(validations).values({ marcheId, niveau, utilisateurId, decision, commentaire: note });
  const suite = decision === 'SOUMIS' ? { etatValidation: 'EN_VALIDATION', niveauValidation: 1 }
    : decision === 'RENVOYE' ? { etatValidation: 'MONTAGE', niveauValidation: 0 }
      : e.niveau >= e.niveaux ? { etatValidation: 'VALIDE', niveauValidation: e.niveaux } : { etatValidation: 'EN_VALIDATION', niveauValidation: e.niveau + 1 };
  await db.update(marches).set(suite).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return (await etatValidation(marcheId, entrepriseId, utilisateurId))!;
}

/** Dossiers qui attendent la décision de cet utilisateur (validateur du niveau en cours). */
export async function aValider(entrepriseId: number, utilisateurId: number): Promise<{ marcheId: number; numeroDao: string; objet: string; niveau: number; niveaux: number }[]> {
  const c = await getCircuit(entrepriseId);
  const l = await db.select({ id: marches.id, numeroDao: marches.numeroDao, objet: marches.objetMarche, niveau: marches.niveauValidation }).from(marches)
    .where(and(eq(marches.entrepriseId, entrepriseId), eq(marches.etatValidation, 'EN_VALIDATION')));
  const r = [];
  for (const m of l) {
    if (!(c.validateurs[m.niveau] ?? []).includes(utilisateurId)) continue;
    const e = await etatValidation(m.id, entrepriseId, utilisateurId);
    if (e?.peutValider) r.push({ marcheId: m.id, numeroDao: m.numeroDao, objet: m.objet, niveau: m.niveau, niveaux: c.niveaux });
  }
  return r;
}

/** Dossier final autorisé ? Oui sans circuit configuré ; sinon seulement une fois validé à tous les niveaux. */
export async function finalisationAutorisee(marcheId: number, entrepriseId: number): Promise<{ ok: boolean; raison?: string }> {
  const c = await getCircuit(entrepriseId);
  if (c.niveaux < 2) return { ok: true };
  const [m] = await db.select({ etat: marches.etatValidation, niveau: marches.niveauValidation }).from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  if (m?.etat === 'VALIDE') return { ok: true };
  return { ok: false, raison: m?.etat === 'EN_VALIDATION'
    ? `Dossier en cours de validation (niveau ${m.niveau} sur ${c.niveaux}) : le dossier final sera disponible après toutes les validations.`
    : `Dossier non validé : soumettez-le à validation (${c.niveaux} niveaux) avant de produire le dossier final.` };
}
