// Partie 5 — La lettre « libre » (hors marché, hors DAO) est supprimée : une lettre de soumission ne s'établit
// qu'au modèle du DAO du dossier (page Lettre du dossier). Cette adresse répond 410 pour les anciens clients.
import type { FastifyInstance } from 'fastify';

export async function lettresRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/lettres/generer', async (_req, reply) => reply.code(410).send({
    erreur: 'La lettre libre n’existe plus : la lettre de soumission suit le modèle du DAO. Ouvrez le dossier puis « Lettre de soumission ».',
  }));
}
