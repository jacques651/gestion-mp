// Étape 1 · Routes de la checklist du dossier : statut des pièces, NÉANT, non exigée, pièces jointes
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { marcheDeLEntreprise } from '@backend/services/lignes.service';
import { enregistrerFichier, lireEnvoi, TAILLE_MAX_FICHIER, TYPES_MIME, typeFichier } from '@backend/services/fichiers.service';
import { annulerSaisie, checklistMarche, completudeMarches, enregistrerSaisie, fichierPiece, pieceConnue } from '@backend/services/checklist.service';
import { PIECES_DOSSIER } from '@domain/rules/dossier.rules';

type ParamsPiece = { Params: { id: string; code: string } };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function checklistRoutes(app: FastifyInstance): Promise<void> {
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX_FICHIER + 1, files: 1, fields: 5 } });
  }

  app.get('/api/dossiers/completude', async (req) => completudeMarches(entrepriseCourante(req)));

  app.get<{ Params: { id: string } }>('/api/marches/:id/checklist', async (req, reply) =>
    (await checklistMarche(Number(req.params.id), entrepriseCourante(req))) ?? reply.code(404).send({ erreur: 'Marché introuvable.' }));

  /** Choix sans fichier : « NEANT » (formulaires concernés) ou « NON_EXIGEE » (pièce non demandée par ce DAO). */
  /** Lot 6 · « DEROGATION » : passer outre une pièce incomplète, avec un motif (l'avertissement reste affiché). */
  app.put<ParamsPiece & { Body: { statut?: string; motif?: string } }>('/api/marches/:id/checklist/:code', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const def = PIECES_DOSSIER.find((p) => p.code === req.params.code);
    if (!def) return reply.code(404).send({ erreur: 'Pièce inconnue.' });
    const statut = req.body?.statut;
    if (statut === 'DEROGATION') {
      const motif = String(req.body?.motif ?? '').replace(/\s+/g, ' ').trim();
      if (motif.length < 3 || motif.length > 300) return reply.code(400).send({ erreur: 'Indiquez le motif (3 à 300 caractères) pour passer outre.' });
      const c = await checklistMarche(m.id, entrepriseCourante(req));
      const el = c?.elements.find((x) => x.code === def.code);
      if (!el || (el.statut !== 'A_COMPLETER' && el.statut !== 'EXPIREE')) return reply.code(400).send({ erreur: 'Seule une pièce incomplète peut être passée outre.' });
      await enregistrerSaisie(m.id, entrepriseCourante(req), def.code, { statut, motif });
      return checklistMarche(m.id, entrepriseCourante(req));
    }
    if (statut !== 'NEANT' && statut !== 'NON_EXIGEE') return reply.code(400).send({ erreur: 'Statut attendu : NEANT, NON_EXIGEE ou DEROGATION.' });
    if (statut === 'NEANT' && def.nature !== 'NEANT') return reply.code(400).send({ erreur: 'Cette pièce ne peut pas être déclarée « NÉANT ».' });
    await enregistrerSaisie(m.id, entrepriseCourante(req), def.code, { statut, fichier: null, nomOrigine: null, dateExpiration: null, motif: null });
    return checklistMarche(m.id, entrepriseCourante(req));
  });

  app.delete<ParamsPiece>('/api/marches/:id/checklist/:code', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    if (!m || !pieceConnue(req.params.code)) return reply.code(404).send({ erreur: 'Pièce introuvable.' });
    await annulerSaisie(m.id, entrepriseCourante(req), req.params.code);
    return checklistMarche(m.id, entrepriseCourante(req));
  });

  /** Fichier de la pièce (PDF, PNG, JPG) ; champ facultatif « dateExpiration » (AAAA-MM-JJ) contrôlé à la date limite. */
  app.post<ParamsPiece>('/api/marches/:id/checklist/:code/fichier', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseId);
    if (!m || !pieceConnue(req.params.code)) return reply.code(404).send({ erreur: 'Pièce introuvable.' });
    const envoi = await lireEnvoi(req);
    if ('erreur' in envoi) return reply.code(envoi.statut).send({ erreur: envoi.erreur });
    if (!envoi.tampon) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    const date = envoi.champs.dateExpiration || null;
    if (date && !DATE.test(date)) return reply.code(400).send({ erreur: 'Date d’expiration au format AAAA-MM-JJ.' });
    const r = enregistrerFichier(entrepriseId, 'piece', envoi.tampon);
    if ('erreur' in r) return reply.code(422).send({ erreur: r.erreur });
    await enregistrerSaisie(m.id, entrepriseId, req.params.code, { statut: 'JOINTE', fichier: r.nom, nomOrigine: envoi.nomOrigine.slice(0, 150), dateExpiration: date });
    return reply.code(201).send(await checklistMarche(m.id, entrepriseId));
  });

  app.get<ParamsPiece>('/api/marches/:id/checklist/:code/fichier', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseId);
    const f = m ? await fichierPiece(m.id, entrepriseId, req.params.code) : null;
    if (!f) return reply.code(404).send({ erreur: 'Fichier introuvable.' });
    return reply.header('Content-Type', TYPES_MIME[typeFichier(f.contenu) ?? 'pdf']).send(f.contenu);
  });
}
