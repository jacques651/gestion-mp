// Partie 5 — Route de génération de la lettre de soumission
import type { FastifyInstance } from 'fastify';
import type { LettreData } from '@domain/entities';
import { genererLettrePDF, validerLettre } from '@backend/services/lettre.service';

export async function lettresRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: Partial<LettreData> }>('/api/lettres/generer', async (req, reply) => {
    const donnees = req.body ?? {};
    const problemes = validerLettre(donnees);
    if (problemes.length) {
      return reply.code(400).send({ erreur: `Champs manquants ou invalides : ${problemes.join(', ')}` });
    }
    const pdf = await genererLettrePDF({
      entrepriseAdresse: '', entrepriseTelephone: '', banqueCaution: '', signataireQualite: '',
      lieu: 'Ouagadougou', estFinancementExterieur: false, dateDepot: new Date().toISOString().slice(0, 10),
      ...donnees,
    } as LettreData);
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', 'attachment; filename="lettre-soumission.pdf"')
      .send(pdf);
  });
}
