// Lot 6 · Routes des contrôles de l'offre technique : fiches techniques par fourniture, personnel exigé par le DAO
import fs from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { marcheDeLEntreprise } from '@backend/services/lignes.service';
import { enregistrerFichier, lireEnvoi, TAILLE_MAX_FICHIER, TYPES_MIME, typeFichier } from '@backend/services/fichiers.service';
import {
  affecterExpert, ajouterFournitures, ajouterPoste, cheminFiche, joindreFiche, listerFiches, listerPostes, reprendreLignesDevis, supprimerFourniture, supprimerPoste,
} from '@backend/services/controles-technique.service';

type P = { Params: { id: string; fid?: string } };

export async function controlesTechniqueRoutes(app: FastifyInstance): Promise<void> {
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX_FICHIER + 1, files: 1, fields: 5 } });
  }
  const marche = async (req: { params: { id: string } }, ent: number) => marcheDeLEntreprise(Number(req.params.id), ent);

  // --- Fiches techniques ---
  app.get<P>('/api/marches/:id/fiches-techniques', async (req, reply) => {
    const m = await marche(req, entrepriseCourante(req));
    return m ? listerFiches(m.id) : reply.code(404).send({ erreur: 'Marché introuvable.' });
  });
  /** Ajout de fournitures : { designations: [...] } ou { depuisDevis: true } (reprise des lignes du devis). */
  app.post<P & { Body: { designations?: unknown; depuisDevis?: boolean } }>('/api/marches/:id/fiches-techniques', async (req, reply) => {
    const m = await marche(req, entrepriseCourante(req));
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    if (req.body?.depuisDevis) return reply.code(201).send(await reprendreLignesDevis(m.id));
    const d = Array.isArray(req.body?.designations) ? req.body.designations.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
    if (!d.length) return reply.code(400).send({ erreur: 'Indiquez au moins une fourniture.' });
    return reply.code(201).send(await ajouterFournitures(m.id, d.slice(0, 200)));
  });
  app.delete<P>('/api/marches/:id/fiches-techniques/:fid', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marche(req, ent);
    if (!m || !(await supprimerFourniture(m.id, ent, Number(req.params.fid)))) return reply.code(404).send({ erreur: 'Fourniture introuvable.' });
    return listerFiches(m.id);
  });
  app.post<P>('/api/marches/:id/fiches-techniques/:fid/fichier', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marche(req, ent);
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const envoi = await lireEnvoi(req);
    if ('erreur' in envoi) return reply.code(envoi.statut).send({ erreur: envoi.erreur });
    if (!envoi.tampon) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    const r = enregistrerFichier(ent, 'piece', envoi.tampon);
    if ('erreur' in r) return reply.code(422).send({ erreur: r.erreur });
    if (!(await joindreFiche(m.id, ent, Number(req.params.fid), r.nom, envoi.nomOrigine.slice(0, 150)))) return reply.code(404).send({ erreur: 'Fourniture introuvable.' });
    return reply.code(201).send(await listerFiches(m.id));
  });
  app.get<P>('/api/marches/:id/fiches-techniques/:fid/fichier', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marche(req, ent);
    const f = m ? await cheminFiche(m.id, ent, Number(req.params.fid)) : null;
    if (!f) return reply.code(404).send({ erreur: 'Fichier introuvable.' });
    const contenu = fs.readFileSync(f.chemin);
    return reply.header('Content-Type', TYPES_MIME[typeFichier(contenu) ?? 'pdf']).send(contenu);
  });

  // --- Personnel exigé ---
  app.get<P>('/api/marches/:id/personnel-exige', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marche(req, ent);
    return m ? listerPostes(m.id, ent) : reply.code(404).send({ erreur: 'Marché introuvable.' });
  });
  app.post<P & { Body: { poste?: unknown; qualification?: unknown } }>('/api/marches/:id/personnel-exige', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marche(req, ent);
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const poste = typeof req.body?.poste === 'string' ? req.body.poste.trim() : '';
    if (!poste || poste.length > 150) return reply.code(400).send({ erreur: 'Intitulé du poste obligatoire (150 caractères maximum).' });
    await ajouterPoste(m.id, poste, typeof req.body?.qualification === 'string' ? req.body.qualification : null);
    return reply.code(201).send(await listerPostes(m.id, ent));
  });
  app.put<P & { Body: { expertId?: unknown } }>('/api/marches/:id/personnel-exige/:fid', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marche(req, ent);
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const x = req.body?.expertId;
    if (x !== null && !Number.isInteger(x)) return reply.code(400).send({ erreur: 'Expert invalide.' });
    if (!(await affecterExpert(m.id, ent, Number(req.params.fid), x as number | null))) return reply.code(404).send({ erreur: 'Poste ou expert introuvable.' });
    return listerPostes(m.id, ent);
  });
  app.delete<P>('/api/marches/:id/personnel-exige/:fid', async (req, reply) => {
    const ent = entrepriseCourante(req);
    const m = await marche(req, ent);
    if (!m || !(await supprimerPoste(m.id, Number(req.params.fid)))) return reply.code(404).send({ erreur: 'Poste introuvable.' });
    return listerPostes(m.id, ent);
  });
}
