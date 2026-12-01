// Partie 22.3 — Comptes utilisateurs
import { count, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { entreprises, utilisateurs } from '@backend/db/schema';
import { hasherMotDePasse, verifierMotDePasse, signerJeton, type Role } from '@backend/services/securite.service';

export interface InscriptionData {
  nom: string;
  email: string;
  motDePasse: string;
  entrepriseNom: string;
  /** Facultatif : l'IFU peut être saisi plus tard dans « Fiche de l’entreprise ». */
  entrepriseIfu?: string | null;
  regimeImposition?: string;
}

export interface UtilisateurPublic {
  id: number;
  email: string;
  nom: string | null;
  role: Role;
  entrepriseId: number | null;
  entrepriseNom: string | null;
  doitChangerMotDePasse: boolean;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validerInscription(d: Partial<InscriptionData>): string[] {
  const p: string[] = [];
  if (!d.nom?.trim()) p.push('nom obligatoire');
  if (!EMAIL.test(d.email?.trim() ?? '')) p.push('email invalide');
  if ((d.motDePasse ?? '').length < 8) p.push('mot de passe de 8 caractères minimum');
  if (!d.entrepriseNom?.trim()) p.push("nom de l'entreprise obligatoire");
  return p;
}

export class ErreurMetier extends Error {
  constructor(message: string, public statusCode: number) { super(message); }
}

/**
 * Inscription : crée l'entreprise ET son premier utilisateur dans une transaction.
 * Le tout premier compte de l'installation devient ADMIN (gestion de la mercuriale) ; les suivants SOUMISSIONNAIRE.
 * On ne peut jamais se rattacher à une entreprise existante par ce biais (isolation des données).
 */
export async function inscrire(d: InscriptionData): Promise<UtilisateurPublic> {
  const email = d.email.trim().toLowerCase();
  // IFU facultatif : null si absent ou vide (plusieurs entreprises peuvent avoir un IFU NULL)
  const ifu = d.entrepriseIfu?.trim().toUpperCase() || null;
  const hache = await hasherMotDePasse(d.motDePasse);

  return db.transaction(async (tx) => {
    const [dejaEmail] = await tx.select({ id: utilisateurs.id }).from(utilisateurs).where(eq(utilisateurs.email, email));
    if (dejaEmail) throw new ErreurMetier('Un compte existe déjà avec cet email.', 409);
    const [{ total }] = await tx.select({ total: count() }).from(utilisateurs);
    const role: Role = total === 0 ? 'ADMIN' : 'SOUMISSIONNAIRE';

    // Entreprise déjà présente avec cet IFU :
    // - si elle a déjà un compte → refus (on ne rejoint pas les données d'une autre entreprise) ;
    // - si elle n'a aucun compte (créée avant l'authentification) → rattachée à ce premier compte (migration).
    let [e] = ifu ? await tx.select().from(entreprises).where(eq(entreprises.ifu, ifu)) : [];
    if (e) {
      const [proprietaire] = await tx.select({ id: utilisateurs.id }).from(utilisateurs).where(eq(utilisateurs.entrepriseId, e.id));
      if (proprietaire) throw new ErreurMetier(`Une entreprise avec l'IFU ${ifu} est déjà inscrite. Demandez un accès à son administrateur.`, 409);
    } else {
      [e] = await tx.insert(entreprises).values({
        raisonSociale: d.entrepriseNom.trim(), ifu, regimeImposition: d.regimeImposition === 'CSI' ? 'CSI' : 'RNI',
      }).returning();
    }
    const [u] = await tx.insert(utilisateurs).values({
      email, motDePasseHache: hache, nom: d.nom.trim(), role, entrepriseId: e.id,
    }).returning();
    return { id: u.id, email: u.email, nom: u.nom, role, entrepriseId: e.id, entrepriseNom: e.raisonSociale, doitChangerMotDePasse: false };
  });
}

/** Connexion : renvoie un jeton ou null (message volontairement identique email inconnu / mauvais mot de passe). */
export async function connecter(email: string, motDePasse: string): Promise<{ token: string; utilisateur: UtilisateurPublic } | null> {
  const [u] = await db.select().from(utilisateurs).where(eq(utilisateurs.email, email.trim().toLowerCase()));
  if (!u || !(await verifierMotDePasse(motDePasse, u.motDePasseHache))) return null;
  const utilisateur = await getUtilisateur(u.id);
  if (!utilisateur) return null;
  const jeton = signerJeton({
    userId: u.id, entrepriseId: u.entrepriseId, role: u.role as Role,
    ...(u.doitChangerMotDePasse ? { mdpAChanger: true } : {}),
  });
  return { token: jeton, utilisateur };
}

export async function getUtilisateur(id: number): Promise<UtilisateurPublic | null> {
  const [u] = await db.select({
    id: utilisateurs.id, email: utilisateurs.email, nom: utilisateurs.nom, role: utilisateurs.role,
    entrepriseId: utilisateurs.entrepriseId, entrepriseNom: entreprises.raisonSociale, doitChangerMotDePasse: utilisateurs.doitChangerMotDePasse,
  }).from(utilisateurs).leftJoin(entreprises, eq(utilisateurs.entrepriseId, entreprises.id)).where(eq(utilisateurs.id, id));
  return u ? { ...u, role: u.role as Role } : null;
}

/** Partie 26 — Changement de mot de passe (l'ancien est exigé). */
export async function changerMotDePasse(userId: number, actuel: string, nouveau: string): Promise<string> {
  if (nouveau.length < 8) throw new ErreurMetier('Le nouveau mot de passe doit contenir au moins 8 caractères.', 400);
  if (nouveau === actuel) throw new ErreurMetier("Le nouveau mot de passe doit être différent de l'ancien.", 400);
  const [u] = await db.select().from(utilisateurs).where(eq(utilisateurs.id, userId));
  if (!u || !(await verifierMotDePasse(actuel, u.motDePasseHache))) throw new ErreurMetier('Mot de passe actuel incorrect.', 400);
  await db.update(utilisateurs)
    .set({ motDePasseHache: await hasherMotDePasse(nouveau), doitChangerMotDePasse: false })
    .where(eq(utilisateurs.id, userId));
  // Nouveau jeton sans le drapeau « mot de passe à changer »
  return signerJeton({ userId: u.id, entrepriseId: u.entrepriseId, role: u.role as Role });
}
