// Historique des fichiers importés : liste et téléchargement des DAO (entreprise) et des mercuriales (commun)
import fs from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { fichierDao, fichierMercuriale, listerDaos, supprimerDao } from '@backend/services/historique-fichiers.service';
import { listerVersions } from '@backend/services/mercuriale.service';

const MIME: Record<string, string> = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv' };
const mime = (chemin: string) => MIME[chemin.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream';
const disposition = (nom: string) => `attachment; filename="${nom.replace(/[^\w.\- ]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nom)}`;

export async function historiqueFichiersRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/fichiers-importes', async (req) => ({ daos: await listerDaos(entrepriseCourante(req)), mercuriales: await listerVersions() }));
  app.get<{ Params: { id: string } }>('/api/fichiers-importes/daos/:id/fichier', async (req, reply) => {
    const f = await fichierDao(entrepriseCourante(req), Number(req.params.id));
    if (!f) return reply.code(404).send({ erreur: 'Fichier introuvable.' });
    return reply.header('Content-Type', mime(f.chemin)).header('Content-Disposition', disposition(f.nom)).send(fs.readFileSync(f.chemin));
  });
  app.delete<{ Params: { id: string } }>('/api/fichiers-importes/daos/:id', async (req, reply) => {
    const r = await supprimerDao(entrepriseCourante(req), Number(req.params.id));
    if (r === 'INTROUVABLE') return reply.code(404).send({ erreur: 'DAO introuvable.' });
    if (r !== 'OK') return reply.code(409).send({ erreur: `Ce DAO est celui du dossier ${r.utilisePar} : il ne peut pas être supprimé tant que le dossier l’utilise (remplacez d’abord le DAO du dossier, ou supprimez le dossier).` });
    return reply.code(204).send();
  });
  app.get<{ Params: { id: string } }>('/api/mercuriale/versions/:id/fichier', async (req, reply) => {
    const f = await fichierMercuriale(Number(req.params.id));
    if (!f) return reply.code(404).send({ erreur: 'Fichier d’origine non conservé pour cette version.' });
    return reply.header('Content-Type', mime(f.chemin)).header('Content-Disposition', disposition(f.nom)).send(fs.readFileSync(f.chemin));
  });
}
