// Lot 7 · Routes du laboratoire de prix (taux par catégorie, saisie par ligne du devis)
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { marcheDeLEntreprise } from '@backend/services/lignes.service';
import { enregistrerPrix, enregistrerTaux, laboratoire, listerTaux } from '@backend/services/laboratoire-prix.service';
import { validerEntreePrix, validerTaux, type EntreePrix, type TauxCategorie } from '@domain/rules/laboratoire-prix.rules';

export async function laboratoirePrixRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/laboratoire/taux', async (req) => listerTaux(entrepriseCourante(req)));
  app.put<{ Body: Partial<TauxCategorie> }>('/api/laboratoire/taux', async (req, reply) => {
    const p = validerTaux(req.body ?? {});
    if (p.length) return reply.code(400).send({ erreur: `Taux invalides : ${p.join(', ')}.` });
    return enregistrerTaux(entrepriseCourante(req), req.body as TauxCategorie);
  });
  app.get<{ Params: { id: string } }>('/api/marches/:id/laboratoire', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marcheDeLEntreprise(Number(req.params.id), ent);
    return m ? laboratoire(m.id, ent) : reply.code(404).send({ erreur: 'Marché introuvable.' });
  });
  app.put<{ Params: { id: string; ligneId: string }; Body: Partial<EntreePrix> }>('/api/marches/:id/laboratoire/:ligneId', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marcheDeLEntreprise(Number(req.params.id), ent);
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const e = { ...req.body, autresFrais: req.body?.autresFrais ?? 0, prixRetenu: req.body?.prixRetenu ?? null };
    const p = validerEntreePrix(e);
    if (p.length) return reply.code(400).send({ erreur: `Saisie invalide : ${p.join(', ')}.` });
    if (!(await listerTaux(ent)).some((t) => t.code === e.categorie)) return reply.code(400).send({ erreur: 'Catégorie inconnue.' });
    return (await enregistrerPrix(m.id, ent, Number(req.params.ligneId), e as EntreePrix, m.utiliserMercuriale)) ?? reply.code(404).send({ erreur: 'Ligne introuvable.' });
  });
}
