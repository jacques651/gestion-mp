// Partie 19.2 — Routes HTTP des offres financières
import type { FastifyInstance } from 'fastify';
import { verifierLigneOffre } from '@backend/services/offres.service';

interface CorpsVerification {
  prixSaisi?: unknown;
  codeArticle?: unknown;
  epicentre?: unknown;
}

export async function offresRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: CorpsVerification }>('/api/offres/verifier-ligne', async (req, reply) => {
    const { prixSaisi, codeArticle, epicentre } = req.body ?? {};

    // Validation : les 3 champs sont requis
    const manquants: string[] = [];
    if (typeof prixSaisi !== 'number') manquants.push('prixSaisi (nombre)');
    if (typeof codeArticle !== 'string' || !codeArticle.trim()) manquants.push('codeArticle');
    if (typeof epicentre !== 'string' || !epicentre.trim()) manquants.push('epicentre');
    if (manquants.length) {
      return reply.code(400).send({ erreur: `Champs manquants ou invalides : ${manquants.join(', ')}` });
    }

    return verifierLigneOffre(
      prixSaisi as number,
      (codeArticle as string).trim(),
      (epicentre as string).trim().toUpperCase()
    );
  });
}
