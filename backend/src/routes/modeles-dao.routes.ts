// Conformité au DAO : lecture du DAO (lettre, CV, ordre), CV des experts au modèle du DAO, ordre des pièces
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { enregistrerFormulaireDao, formulairesDao, majProfil, definirModeleCv, definirOrdre, enregistrerCvDao, etatConformite, genererCvDaoPdf, getCvDao, lireDao } from '@backend/services/modeles-dao.service';
import type { OrdreDao } from '@domain/utils/modeles-dao';

type P = { Params: { id: string } };
type PE = { Params: { id: string; expertId: string } };
const introuvable = { erreur: 'Marché ou expert introuvable.' };

export async function modelesDaoRoutes(app: FastifyInstance): Promise<void> {
  // Le DAO joint est lu automatiquement la première fois (profil, modèles, ordre) : rien à cliquer
  app.get<P>('/api/marches/:id/conformite-dao', async (req, reply) => {
    const id = Number(req.params.id); const ent = entrepriseCourante(req);
    const e = await etatConformite(id, ent);
    if (!e) return reply.code(404).send(introuvable);
    if (e.aUnDao && !e.profil) { try { const r = await lireDao(id, ent); if (r && r !== 'SANS_DAO') return r; } catch { /* DAO illisible : état actuel */ } }
    return e;
  });
  app.post<P>('/api/marches/:id/conformite-dao/lire', async (req, reply) => {
    const r = await lireDao(Number(req.params.id), entrepriseCourante(req));
    if (r === 'SANS_DAO') return reply.code(422).send({ erreur: 'Aucun DAO conservé pour ce dossier : joignez-le d’abord (Documents de référence).' });
    return r ?? reply.code(404).send(introuvable);
  });
  app.put<P & { Body: OrdreDao }>('/api/marches/:id/conformite-dao/ordre', async (req, reply) => {
    const ent = entrepriseCourante(req);
    if (!(await definirOrdre(Number(req.params.id), ent, req.body))) return reply.code(404).send(introuvable);
    return etatConformite(Number(req.params.id), ent);
  });
  // Formulaires de la Section III au modèle du DAO : champs entre crochets
  app.get<P>('/api/marches/:id/formulaires-dao', async (req, reply) => (await formulairesDao(Number(req.params.id), entrepriseCourante(req))) ?? reply.code(404).send(introuvable));
  app.put<{ Params: { id: string; code: string }; Body: { valeurs?: Record<string, string> } }>('/api/marches/:id/formulaires-dao/:code', async (req, reply) => {
    const ent = entrepriseCourante(req);
    if (!(await enregistrerFormulaireDao(Number(req.params.id), ent, req.params.code, req.body?.valeurs ?? {}))) return reply.code(404).send(introuvable);
    return formulairesDao(Number(req.params.id), ent);
  });
  // Profil du DAO : corrections et validation (figé ensuite pour ce dossier)
  app.put<P & { Body: Parameters<typeof majProfil>[2] }>('/api/marches/:id/conformite-dao/profil', async (req, reply) =>
    (await majProfil(Number(req.params.id), entrepriseCourante(req), req.body ?? {})) ?? reply.code(404).send(introuvable));
  app.put<P & { Body: { modele?: string | null } }>('/api/marches/:id/conformite-dao/modele-cv', async (req, reply) => {
    const t = req.body?.modele ?? null;
    if (t !== null && (typeof t !== 'string' || t.length > 20000)) return reply.code(400).send({ erreur: 'Modèle invalide (20 000 caractères maximum).' });
    const ent = entrepriseCourante(req);
    if (!(await definirModeleCv(Number(req.params.id), ent, t))) return reply.code(404).send(introuvable);
    return etatConformite(Number(req.params.id), ent);
  });
  app.get<PE>('/api/marches/:id/cv-dao/:expertId', async (req, reply) =>
    (await getCvDao(Number(req.params.id), entrepriseCourante(req), Number(req.params.expertId))) ?? reply.code(404).send(introuvable));
  app.put<PE & { Body: { valeurs?: Record<string, string> } }>('/api/marches/:id/cv-dao/:expertId', async (req, reply) => {
    const ent = entrepriseCourante(req);
    if (!(await enregistrerCvDao(Number(req.params.id), ent, Number(req.params.expertId), req.body?.valeurs ?? {}))) return reply.code(404).send(introuvable);
    return getCvDao(Number(req.params.id), ent, Number(req.params.expertId));
  });
  app.get<PE>('/api/marches/:id/cv-dao/:expertId/pdf', async (req, reply) => {
    const pdf = await genererCvDaoPdf(Number(req.params.id), entrepriseCourante(req), Number(req.params.expertId));
    if (!pdf) return reply.code(404).send({ erreur: 'Aucun modèle de CV du DAO pour ce dossier.' });
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="cv-dao-${req.params.expertId}.pdf"`).send(pdf);
  });
}
