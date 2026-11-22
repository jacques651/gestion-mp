// Partie 6 · Routes des experts (CV) de l'entreprise connectée
import type { FastifyInstance } from 'fastify';
import { validerExpert, type DonneesExpert } from '@domain/entities';
import { nettoyerNomFichier } from '@domain/utils/dossier';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { creerExpert, genererCvPdf, getExpert, listerExperts, majExpert, supprimerExpert } from '@backend/services/experts.service';
import { getEntreprise } from '@backend/services/entreprise.service';

type Params = { Params: { id: string } };

export async function expertsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/experts', async (req) => listerExperts(entrepriseCourante(req)));

  app.post<{ Body: Partial<DonneesExpert> }>('/api/experts', async (req, reply) => {
    const p = validerExpert(req.body ?? {});
    if (p.length) return reply.code(400).send({ erreur: `Expert invalide : ${p.join(', ')}.` });
    return reply.code(201).send(await creerExpert(entrepriseCourante(req), req.body as DonneesExpert));
  });

  app.put<Params & { Body: Partial<DonneesExpert> }>('/api/experts/:id', async (req, reply) => {
    const p = validerExpert(req.body ?? {});
    if (p.length) return reply.code(400).send({ erreur: `Expert invalide : ${p.join(', ')}.` });
    const e = await majExpert(Number(req.params.id), entrepriseCourante(req), req.body as DonneesExpert);
    return e ?? reply.code(404).send({ erreur: 'Expert introuvable.' });
  });

  app.delete<Params>('/api/experts/:id', async (req, reply) => {
    if (!(await supprimerExpert(Number(req.params.id), entrepriseCourante(req)))) return reply.code(404).send({ erreur: 'Expert introuvable.' });
    return reply.code(204).send();
  });

  // CV en PDF (format « personnel clé »)
  app.get<Params>('/api/experts/:id/cv', async (req, reply) => {
    const e = await getExpert(Number(req.params.id), entrepriseCourante(req));
    if (!e) return reply.code(404).send({ erreur: 'Expert introuvable.' });
    const entreprise = await getEntreprise(entrepriseCourante(req));
    return reply.header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="CV_${nettoyerNomFichier(e.nomComplet)}.pdf"`)
      .send(await genererCvPdf(e, entreprise?.raisonSociale ?? ''));
  });
}
