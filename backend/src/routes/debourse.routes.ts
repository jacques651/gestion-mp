// Partie 6.3 — Route du simulateur de déboursé sec
import type { FastifyInstance } from 'fastify';
import type { EntreeDebourse } from '@domain/rules/debourse.rules';
import { calculerPrixVente } from '@backend/services/debourse.service';

export async function debourseRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: Partial<EntreeDebourse> }>('/api/debourse/simuler', async (req, reply) => {
    const r = calculerPrixVente(req.body ?? {});
    if (!r.ok) return reply.code(400).send({ erreur: `Saisie invalide : ${r.erreurs.join(', ')}.` });
    return r.resultat;
  });
}
