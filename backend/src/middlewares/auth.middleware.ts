// Partie 22.2 — Contrôle d'accès : jeton obligatoire, rôles, entreprise de l'utilisateur
import type { FastifyReply, FastifyRequest } from 'fastify';
import { verifierJeton, type Role, type UtilisateurJeton } from '@backend/services/securite.service';

declare module 'fastify' {
  interface FastifyRequest {
    user?: UtilisateurJeton;
  }
}

/** preHandler : exige un en-tête « Authorization: Bearer <jeton> » valide. */
export async function authentifier(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const entete = req.headers.authorization ?? '';
  const [schema, jeton] = entete.split(' ');
  const user = schema === 'Bearer' && jeton ? verifierJeton(jeton) : null;
  if (!user) {
    return reply.code(401).send({ erreur: 'Authentification requise. Veuillez vous connecter.' });
  }
  // Sécurité — mot de passe par défaut : tant qu'il n'est pas changé, seules les routes /api/auth/* répondent
  if (user.mdpAChanger && !req.url.startsWith('/api/auth/')) {
    return reply.code(403).send({ code: 'MOT_DE_PASSE_A_CHANGER', erreur: 'Changez votre mot de passe avant de continuer.' });
  }
  req.user = user;
}

/** preHandler : exige l'un des rôles donnés (à placer après authentifier). */
export function verifierRole(roles: Role[]) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.user || !roles.includes(req.user.role)) {
      return reply.code(403).send({ erreur: 'Accès refusé : droits insuffisants.' });
    }
  };
}

/** Entreprise de l'utilisateur connecté (pour filtrer les données). Lance une erreur 403 si absente. */
export function entrepriseCourante(req: FastifyRequest): number {
  const id = req.user?.entrepriseId;
  if (typeof id !== 'number') {
    throw Object.assign(new Error("Aucune entreprise n'est rattachée à ce compte."), { statusCode: 403 });
  }
  return id;
}
