// Partie 8 — Routes du groupement d'entreprises
import type { FastifyInstance } from 'fastify';
import type { NouveauGroupementData } from '@domain/entities';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import {
  creerGroupement, ErreurGroupement, genererAccordGroupement, getGroupementDuMarche, supprimerGroupement,
} from '@backend/services/groupement.service';
import { db } from '@backend/db/index';
import { entreprises } from '@backend/db/schema';
import { eq } from 'drizzle-orm';

export async function groupementsRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Params: { id: string }; Body: Partial<NouveauGroupementData> }>('/api/marches/:id/groupement', async (req, reply) => {
    try {
      const b = req.body ?? {};
      const g = await creerGroupement(Number(req.params.id), entrepriseCourante(req), b.type as NouveauGroupementData['type'], (b.membres ?? []) as NouveauGroupementData['membres']);
      return reply.code(201).send(g);
    } catch (e) {
      if (e instanceof ErreurGroupement) return reply.code(e.statusCode).send({ erreur: e.message });
      throw e;
    }
  });

  app.get<{ Params: { id: string } }>('/api/marches/:id/groupement', async (req, reply) => {
    try {
      const g = await getGroupementDuMarche(Number(req.params.id), entrepriseCourante(req));
      return g ?? reply.code(404).send({ erreur: 'Aucun groupement pour ce marché.' });
    } catch (e) {
      if (e instanceof ErreurGroupement) return reply.code(e.statusCode).send({ erreur: e.message });
      throw e;
    }
  });

  app.delete<{ Params: { id: string } }>('/api/marches/:id/groupement', async (req, reply) => {
    const ok = await supprimerGroupement(Number(req.params.id), entrepriseCourante(req));
    return ok ? reply.code(204).send() : reply.code(404).send({ erreur: 'Aucun groupement pour ce marché.' });
  });

  // Partie 8.2 — Accord de groupement en PDF
  app.get<{ Params: { id: string } }>('/api/groupements/:id/accord-pdf', async (req, reply) => {
    const r = await genererAccordGroupement(Number(req.params.id), entrepriseCourante(req));
    if (!r) return reply.code(404).send({ erreur: 'Groupement introuvable.' });
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="${r.nomFichier}"`).send(r.pdf);
  });

  /** Recherche d'un partenaire par IFU exact : renvoie seulement sa raison sociale (aucune autre donnée). */
  app.get<{ Querystring: { ifu?: string } }>('/api/groupements/partenaire', async (req, reply) => {
    const ifu = String(req.query.ifu ?? '').trim().toUpperCase();
    if (!ifu) return reply.code(400).send({ erreur: 'IFU obligatoire.' });
    const [e] = await db.select({ raisonSociale: entreprises.raisonSociale }).from(entreprises).where(eq(entreprises.ifu, ifu));
    return e ? { trouve: true, ifu, raisonSociale: e.raisonSociale } : { trouve: false, ifu };
  });
}
