// Partie 23.3 — Routes de licence + verrou sur le reste de l'API
// Partie 25 : la licence se gère après connexion (statut public, activation réservée à un ADMIN connecté)
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { activerLicence, etatLicence } from '@backend/services/licence.service';
import { authentifier, verifierRole } from '@backend/middlewares/auth.middleware';

export async function licenceRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/licence/statut', async () => etatLicence());

  app.post<{ Body: { cle?: string } }>('/api/licence/activer', { preHandler: [authentifier, verifierRole(['ADMIN'])] }, async (req, reply) => {
    const cle = String(req.body?.cle ?? '').trim();
    if (!cle) return reply.code(400).send({ erreur: 'Collez la clé de licence.' });
    const r = activerLicence(cle);
    if (!r.ok) return reply.code(400).send({ erreur: r.raison });
    return etatLicence();
  });
}

/** Routes accessibles sans licence : santé, licence et authentification (connexion, inscription, profil). */
const SANS_LICENCE = ['/api/health', '/api/licence/', '/api/auth/'];

/** Hook global : sans licence active, les autres routes /api répondent 403 LICENCE_REQUISE. */
export async function exigerLicence(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!req.url.startsWith('/api/') || SANS_LICENCE.some((r) => req.url.startsWith(r))) return;
  if (!etatLicence().active) {
    return reply.code(403).send({ code: 'LICENCE_REQUISE', erreur: "Licence non activée sur ce poste." });
  }
}
