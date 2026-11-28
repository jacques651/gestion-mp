// Partie 8 et 10 · Routes : marchés similaires, matériel, justificatifs et tableau du matériel d'un marché
import fs from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { TYPES_JUSTIFICATIF, validerMarcheSimilaire, validerMateriel, type DonneesMarcheSimilaire, type DonneesMateriel, type MaterielExige, type TypeJustificatif } from '@domain/entities';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { cheminFichier, enregistrerFichier, lireEnvoi, supprimerFichier, TAILLE_MAX_FICHIER, TYPES_MIME, typeFichier } from '@backend/services/fichiers.service';
import {
  creerMateriel, creerSimilaire, enregistrerJustificatifs, enregistrerMaterielExige, getMateriel, listerMateriels, listerSimilaires,
  majMateriel, majSimilaire, supprimerMateriel, supprimerSimilaire, tableauMaterielMarche,
} from '@backend/services/references.service';

type Params = { Params: { id: string } };

export async function referencesRoutes(app: FastifyInstance): Promise<void> {
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX_FICHIER + 1, files: 1, fields: 5 } });
  }

  // --- Partie 8 : marchés similaires ---
  app.get('/api/marches-similaires', async (req) => listerSimilaires(entrepriseCourante(req)));
  app.post<{ Body: Partial<DonneesMarcheSimilaire> }>('/api/marches-similaires', async (req, reply) => {
    const p = validerMarcheSimilaire(req.body ?? {});
    if (p.length) return reply.code(400).send({ erreur: `Référence invalide : ${p.join(', ')}.` });
    return reply.code(201).send(await creerSimilaire(entrepriseCourante(req), req.body as DonneesMarcheSimilaire));
  });
  app.put<Params & { Body: Partial<DonneesMarcheSimilaire> }>('/api/marches-similaires/:id', async (req, reply) => {
    const p = validerMarcheSimilaire(req.body ?? {});
    if (p.length) return reply.code(400).send({ erreur: `Référence invalide : ${p.join(', ')}.` });
    return (await majSimilaire(Number(req.params.id), entrepriseCourante(req), req.body as DonneesMarcheSimilaire)) ?? reply.code(404).send({ erreur: 'Référence introuvable.' });
  });
  app.delete<Params>('/api/marches-similaires/:id', async (req, reply) =>
    (await supprimerSimilaire(Number(req.params.id), entrepriseCourante(req))) ? reply.code(204).send() : reply.code(404).send({ erreur: 'Référence introuvable.' }));

  // --- Partie 10 : matériel ---
  app.get('/api/materiels', async (req) => listerMateriels(entrepriseCourante(req)));
  app.post<{ Body: Partial<DonneesMateriel> }>('/api/materiels', async (req, reply) => {
    const p = validerMateriel(req.body ?? {});
    if (p.length) return reply.code(400).send({ erreur: `Matériel invalide : ${p.join(', ')}.` });
    return reply.code(201).send(await creerMateriel(entrepriseCourante(req), req.body as DonneesMateriel));
  });
  app.put<Params & { Body: Partial<DonneesMateriel> }>('/api/materiels/:id', async (req, reply) => {
    const p = validerMateriel(req.body ?? {});
    if (p.length) return reply.code(400).send({ erreur: `Matériel invalide : ${p.join(', ')}.` });
    return (await majMateriel(Number(req.params.id), entrepriseCourante(req), req.body as DonneesMateriel)) ?? reply.code(404).send({ erreur: 'Matériel introuvable.' });
  });
  app.delete<Params>('/api/materiels/:id', async (req, reply) =>
    (await supprimerMateriel(Number(req.params.id), entrepriseCourante(req))) ? reply.code(204).send() : reply.code(404).send({ erreur: 'Matériel introuvable.' }));

  // Justificatif : champ « type » (FACTURE, CARTE_GRISE, MISE_A_DISPOSITION) puis le fichier (PDF, PNG ou JPG)
  app.post<Params>('/api/materiels/:id/justificatifs', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    const m = await getMateriel(Number(req.params.id), entrepriseId);
    if (!m) return reply.code(404).send({ erreur: 'Matériel introuvable.' });
    const envoi = await lireEnvoi(req);
    if ('erreur' in envoi) return reply.code(envoi.statut).send({ erreur: envoi.erreur });
    const type = envoi.champs.type as TypeJustificatif;
    if (!(TYPES_JUSTIFICATIF as readonly string[]).includes(type)) return reply.code(400).send({ erreur: 'Type de justificatif : FACTURE, CARTE_GRISE ou MISE_A_DISPOSITION.' });
    if (!envoi.tampon) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    const r = enregistrerFichier(entrepriseId, 'materiel', envoi.tampon);
    if ('erreur' in r) return reply.code(422).send({ erreur: r.erreur });
    // Un seul justificatif par type : le précédent est remplacé
    for (const j of m.justificatifs.filter((x) => x.type === type)) supprimerFichier(entrepriseId, j.fichier);
    const justificatifs = [...m.justificatifs.filter((x) => x.type !== type), { type, fichier: r.nom, nomOrigine: envoi.nomOrigine.slice(0, 150) }];
    return reply.code(201).send(await enregistrerJustificatifs(m.id, entrepriseId, justificatifs));
  });
  app.get<{ Params: { id: string; type: string } }>('/api/materiels/:id/justificatifs/:type', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    const j = (await getMateriel(Number(req.params.id), entrepriseId))?.justificatifs.find((x) => x.type === req.params.type);
    const f = cheminFichier(entrepriseId, j?.fichier);
    if (!f) return reply.code(404).send({ erreur: 'Justificatif introuvable.' });
    const t = fs.readFileSync(f);
    return reply.header('Content-Type', TYPES_MIME[typeFichier(t) ?? 'pdf']).send(t);
  });
  app.delete<{ Params: { id: string; type: string } }>('/api/materiels/:id/justificatifs/:type', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    const m = await getMateriel(Number(req.params.id), entrepriseId);
    const j = m?.justificatifs.find((x) => x.type === req.params.type);
    if (!m || !j) return reply.code(404).send({ erreur: 'Justificatif introuvable.' });
    supprimerFichier(entrepriseId, j.fichier);
    return enregistrerJustificatifs(m.id, entrepriseId, m.justificatifs.filter((x) => x !== j));
  });

  // Tableau du matériel exigé par le DAO, rempli automatiquement
  app.get<Params>('/api/marches/:id/materiel', async (req, reply) =>
    (await tableauMaterielMarche(Number(req.params.id), entrepriseCourante(req))) ?? reply.code(404).send({ erreur: 'Marché introuvable.' }));
  app.put<Params & { Body: { exige?: MaterielExige[] } }>('/api/marches/:id/materiel', async (req, reply) => {
    if (!Array.isArray(req.body?.exige)) return reply.code(400).send({ erreur: 'Liste « exige » attendue.' });
    if (!(await enregistrerMaterielExige(Number(req.params.id), entrepriseCourante(req), req.body.exige))) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return tableauMaterielMarche(Number(req.params.id), entrepriseCourante(req));
  });
}
