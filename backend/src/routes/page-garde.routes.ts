// Partie 10 du manuel (Checklist) · Routes de la page de garde d'un marché
import type { FastifyInstance } from 'fastify';
import { MENTIONS_PAGE_DE_GARDE, validerPageDeGarde, type MentionPageDeGarde, type PageDeGarde } from '@domain/entities';
import { nettoyerNomFichier } from '@domain/utils/dossier';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { enregistrerPageDeGarde, genererPageDeGarde, lirePageDeGarde } from '@backend/services/page-garde.service';

type Params = { Params: { id: string } };

export async function pageGardeRoutes(app: FastifyInstance): Promise<void> {
  app.get<Params>('/api/marches/:id/page-de-garde', async (req, reply) => {
    const p = await lirePageDeGarde(Number(req.params.id), entrepriseCourante(req));
    return p ?? reply.code(404).send({ erreur: 'Marché introuvable.' });
  });

  app.put<Params & { Body: Partial<PageDeGarde> }>('/api/marches/:id/page-de-garde', async (req, reply) => {
    const d = req.body ?? {};
    const probl = validerPageDeGarde(d);
    if (probl.length) return reply.code(400).send({ erreur: `Page de garde invalide : ${probl.join(', ')}.` });
    const p = await enregistrerPageDeGarde(Number(req.params.id), entrepriseCourante(req), d as PageDeGarde);
    return p ?? reply.code(404).send({ erreur: 'Marché introuvable.' });
  });

  // PDF ; ?mention=OFFRE TECHNIQUE | OFFRE FINANCIÈRE | DOSSIER ADMINISTRATIF (technique par défaut)
  app.get<Params & { Querystring: { mention?: string } }>('/api/marches/:id/page-de-garde/pdf', async (req, reply) => {
    const mention = (MENTIONS_PAGE_DE_GARDE as readonly string[]).includes(req.query.mention ?? '') ? req.query.mention as MentionPageDeGarde : 'OFFRE TECHNIQUE';
    const pdf = await genererPageDeGarde(Number(req.params.id), entrepriseCourante(req), mention);
    if (!pdf) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return reply.header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="page-de-garde-${nettoyerNomFichier(mention)}.pdf"`)
      .send(pdf);
  });
}
