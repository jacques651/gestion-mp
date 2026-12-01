// Lettre de soumission conforme au DAO : lecture, saisie des champs, modèle (collé ou ré-extrait), PDF
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { marcheDeLEntreprise } from '@backend/services/lignes.service';
import { definirModele, enregistrerSaisieLettre, extraireDepuisDao, genererLettreDaoPdf, getLettreDao } from '@backend/services/lettre-dao.service';

type P = { Params: { id: string } };

export async function lettreDaoRoutes(app: FastifyInstance): Promise<void> {
  app.get<P & { Querystring: { date?: string } }>('/api/marches/:id/lettre-dao', async (req, reply) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date ?? '') ? req.query.date : undefined;
    return (await getLettreDao(Number(req.params.id), entrepriseCourante(req), date)) ?? reply.code(404).send({ erreur: 'Marché introuvable.' });
  });
  app.put<P & { Body: { valeurs?: Record<string, string>; exclus?: number[] } }>('/api/marches/:id/lettre-dao', async (req, reply) => {
    const ent = entrepriseCourante(req);
    if (!(await enregistrerSaisieLettre(Number(req.params.id), ent, { valeurs: req.body?.valeurs ?? {}, exclus: req.body?.exclus ?? [] }))) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return getLettreDao(Number(req.params.id), ent);
  });
  app.put<P & { Body: { modele?: string | null } }>('/api/marches/:id/lettre-dao/modele', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const t = req.body?.modele ?? null;
    if (t !== null && (typeof t !== 'string' || t.length > 20000)) return reply.code(400).send({ erreur: 'Modèle invalide (20 000 caractères maximum).' });
    if (!(await definirModele(Number(req.params.id), ent, t))) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return getLettreDao(Number(req.params.id), ent);
  });
  app.post<P>('/api/marches/:id/lettre-dao/extraire', async (req, reply) => {
    const ent = entrepriseCourante(req);
    if (!(await marcheDeLEntreprise(Number(req.params.id), ent))) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const r = await extraireDepuisDao(Number(req.params.id), ent);
    if (r === 'SANS_DAO') return reply.code(422).send({ erreur: 'Aucun DAO conservé pour ce marché : joignez-le, ou collez le modèle de la lettre.' });
    if (r === 'INTROUVABLE') return reply.code(422).send({ erreur: 'Modèle de lettre introuvable dans le DAO : collez-le depuis la Section III (Formulaires de soumission).' });
    return getLettreDao(Number(req.params.id), ent);
  });
  app.get<P & { Querystring: { date?: string } }>('/api/marches/:id/lettre-dao.pdf', async (req, reply) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date ?? '') ? req.query.date : undefined;
    const pdf = await genererLettreDaoPdf(Number(req.params.id), entrepriseCourante(req), date);
    if (!pdf) return reply.code(404).send({ erreur: 'Aucun modèle de lettre du DAO pour ce marché.' });
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="lettre-soumission-dao-${req.params.id}.pdf"`).send(pdf);
  });
}
