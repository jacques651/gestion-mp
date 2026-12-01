// Lot 4 · Routes : équipe de l'entreprise, circuit de validation, décisions sur un dossier, dossiers à valider
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import {
  ErreurValidation, aValider, ajouterMembre, decider, enregistrerCircuit, estGestionnaire, etatValidation, getCircuit, listerEquipe, type Circuit,
} from '@backend/services/validation.service';
import type { Decision } from '@domain/rules/validation.rules';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const utilisateur = (req: FastifyRequest) => (req as FastifyRequest & { user: { userId: number } }).user.userId;
const erreur = (reply: FastifyReply, e: unknown) => {
  if (e instanceof ErreurValidation) return reply.code(e.statut).send({ erreur: e.message });
  throw e;
};

export async function validationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/equipe', async (req) => ({ membres: await listerEquipe(entrepriseCourante(req)), gestionnaire: await estGestionnaire(utilisateur(req), entrepriseCourante(req)) }));
  app.post<{ Body: { nom?: string; email?: string; motDePasse?: string } }>('/api/equipe', async (req, reply) => {
    const ent = entrepriseCourante(req);
    if (!(await estGestionnaire(utilisateur(req), ent))) return reply.code(403).send({ erreur: 'Seul le gestionnaire de l’entreprise peut ajouter des collègues.' });
    const d = req.body ?? {};
    if (!d.nom?.trim() || !EMAIL.test(d.email?.trim() ?? '') || (d.motDePasse ?? '').length < 8) return reply.code(400).send({ erreur: 'Nom, email valide et mot de passe provisoire (8 caractères minimum) obligatoires.' });
    try { return reply.code(201).send(await ajouterMembre(ent, { nom: d.nom, email: d.email!, motDePasse: d.motDePasse! })); } catch (e) { return erreur(reply, e); }
  });

  app.get('/api/validation/circuit', async (req) => getCircuit(entrepriseCourante(req)));
  app.put<{ Body: Partial<Circuit> }>('/api/validation/circuit', async (req, reply) => {
    const ent = entrepriseCourante(req);
    if (!(await estGestionnaire(utilisateur(req), ent))) return reply.code(403).send({ erreur: 'Seul le gestionnaire de l’entreprise peut régler le circuit de validation.' });
    try { return await enregistrerCircuit(ent, { niveaux: Number(req.body?.niveaux ?? 0), validateurs: req.body?.validateurs ?? {} }); } catch (e) { return erreur(reply, e); }
  });
  app.get('/api/validation/a-valider', async (req) => aValider(entrepriseCourante(req), utilisateur(req)));

  app.get<{ Params: { id: string } }>('/api/marches/:id/validation', async (req, reply) =>
    (await etatValidation(Number(req.params.id), entrepriseCourante(req), utilisateur(req))) ?? reply.code(404).send({ erreur: 'Marché introuvable.' }));
  for (const [chemin, decision] of [['soumettre', 'SOUMIS'], ['valider', 'VALIDE'], ['renvoyer', 'RENVOYE']] as const) {
    app.post<{ Params: { id: string }; Body: { commentaire?: string } }>(`/api/marches/:id/validation/${chemin}`, async (req, reply) => {
      try { return await decider(Number(req.params.id), entrepriseCourante(req), utilisateur(req), decision as Decision, req.body?.commentaire ?? null); } catch (e) { return erreur(reply, e); }
    });
  }
}
