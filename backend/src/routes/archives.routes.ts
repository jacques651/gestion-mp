// Archives · Routes : versions enregistrées des dossiers montés, DAO d'origine du marché
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import { db } from '@backend/db/index';
import { marches } from '@backend/db/schema';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { marcheDeLEntreprise } from '@backend/services/lignes.service';
import { archiverDossier, fichierArchive, listerArchives, supprimerArchive } from '@backend/services/archives.service';
import { enregistrerDaoImporte } from '@backend/services/historique-fichiers.service';
import { cheminFichier, enregistrerFichier, lireEnvoi, supprimerFichier, TYPES_MIME, typeFichier } from '@backend/services/fichiers.service';

const TAILLE_MAX_DAO = 20 * 1024 * 1024;

export async function archivesRoutes(app: FastifyInstance): Promise<void> {
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX_DAO + 1, files: 1, fields: 5 } });
  }

  app.get('/api/archives', async (req) => listerArchives(entrepriseCourante(req)));
  app.get<{ Params: { id: string } }>('/api/marches/:id/archives', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    return m ? listerArchives(entrepriseCourante(req), m.id) : reply.code(404).send({ erreur: 'Marché introuvable.' });
  });

  /** Enregistre une nouvelle version du dossier monté (corps : { libelle, lieu?, validite? }). */
  app.post<{ Params: { id: string }; Body: { libelle?: string; lieu?: string } }>('/api/marches/:id/archives', async (req, reply) => {
    const r = await archiverDossier(Number(req.params.id), entrepriseCourante(req), String(req.body?.libelle ?? ''),
      { utilisateurId: req.user!.userId, lieu: req.body?.lieu?.slice(0, 80) });
    if (!r) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    if ('erreur' in r) return reply.code(400).send(r);
    return reply.code(201).send(r);
  });

  app.get<{ Params: { id: string } }>('/api/archives/:id/fichier', async (req, reply) => {
    const f = await fichierArchive(Number(req.params.id), entrepriseCourante(req));
    if (!f) return reply.code(404).send({ erreur: 'Archive introuvable.' });
    return reply.header('Content-Type', 'application/zip').header('Content-Disposition', `attachment; filename="${f.nom}"`).send(f.contenu);
  });
  app.delete<{ Params: { id: string } }>('/api/archives/:id', async (req, reply) =>
    (await supprimerArchive(Number(req.params.id), entrepriseCourante(req))) ? reply.code(204).send() : reply.code(404).send({ erreur: 'Archive introuvable.' }));

  // DAO d'origine du marché : joindre (PDF ou Word) ou télécharger
  app.post<{ Params: { id: string } }>('/api/marches/:id/dao', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseId);
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const envoi = await lireEnvoi(req);
    if ('erreur' in envoi) return reply.code(envoi.statut).send({ erreur: envoi.erreur });
    if (!envoi.tampon) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    const r = enregistrerFichier(entrepriseId, 'dao', envoi.tampon, { tailleMax: TAILLE_MAX_DAO, docx: true });
    if ('erreur' in r) return reply.code(422).send({ erreur: r.erreur });
    // Historique des fichiers : l'ancien DAO n'est plus supprimé, il reste dans « Fichiers importés »
    await enregistrerDaoImporte(entrepriseId, r.nom, envoi.nomOrigine || 'DAO', null, m.id);
    await db.update(marches).set({ daoFichier: r.nom, daoNomOrigine: envoi.nomOrigine.slice(0, 150) || 'DAO' }).where(and(eq(marches.id, m.id), eq(marches.entrepriseId, entrepriseId)));
    return reply.code(201).send({ daoNomOrigine: envoi.nomOrigine.slice(0, 150) || 'DAO' });
  });
  app.get<{ Params: { id: string } }>('/api/marches/:id/dao', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    const [m] = await db.select({ f: marches.daoFichier, n: marches.daoNomOrigine }).from(marches).where(and(eq(marches.id, Number(req.params.id)), eq(marches.entrepriseId, entrepriseId)));
    const f = cheminFichier(entrepriseId, m?.f);
    if (!f) return reply.code(404).send({ erreur: 'Aucun DAO conservé pour ce marché.' });
    const t = fs.readFileSync(f);
    return reply.header('Content-Type', TYPES_MIME[typeFichier(t) ?? 'pdf']).header('Content-Disposition', `attachment; filename="${encodeURIComponent(m!.n ?? 'DAO')}"`).send(t);
  });
}
