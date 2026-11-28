// Partie 6 · Routes des experts (CV) de l'entreprise connectée
import type { FastifyInstance } from 'fastify';
import { validerExpert, type DonneesExpert } from '@domain/entities';
import { nettoyerNomFichier } from '@domain/utils/dossier';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import fs from 'node:fs';
import { creerExpert, definirFichierExpert, fichierExpert, genererCvPdf, getExpert, listerExperts, majExpert, optionsCvExpert, supprimerExpert } from '@backend/services/experts.service';
import { cheminFichier, enregistrerFichier, lireEnvoi, TAILLE_MAX_FICHIER, TYPES_MIME, typeFichier } from '@backend/services/fichiers.service';
import { getEntreprise } from '@backend/services/entreprise.service';

type Params = { Params: { id: string } };

export async function expertsRoutes(app: FastifyInstance): Promise<void> {
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX_FICHIER + 1, files: 1, fields: 5 } });
  }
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
      .send(await genererCvPdf(e, entreprise?.raisonSociale ?? '', entreprise ? await optionsCvExpert(e, entreprise) : {}));
  });

  // Partie 9 · Fichiers joints : CV d'origine (PDF uniquement) et diplôme (PDF, PNG ou JPG)
  type ParamsFichier = { Params: { id: string; type: string } };
  const typeValide = (t: string): t is 'cv' | 'diplome' => t === 'cv' || t === 'diplome';
  app.post<ParamsFichier>('/api/experts/:id/fichiers/:type', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    if (!typeValide(req.params.type)) return reply.code(404).send({ erreur: 'Type de fichier inconnu (cv ou diplome).' });
    if (!(await getExpert(Number(req.params.id), entrepriseId))) return reply.code(404).send({ erreur: 'Expert introuvable.' });
    const envoi = await lireEnvoi(req);
    if ('erreur' in envoi) return reply.code(envoi.statut).send({ erreur: envoi.erreur });
    if (!envoi.tampon) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    if (req.params.type === 'cv' && typeFichier(envoi.tampon) !== 'pdf') return reply.code(422).send({ erreur: 'Le CV doit être un fichier PDF.' });
    const r = enregistrerFichier(entrepriseId, req.params.type, envoi.tampon);
    if ('erreur' in r) return reply.code(422).send({ erreur: r.erreur });
    return reply.code(201).send(await definirFichierExpert(Number(req.params.id), entrepriseId, req.params.type, r.nom));
  });
  app.get<ParamsFichier>('/api/experts/:id/fichiers/:type', async (req, reply) => {
    const entrepriseId = entrepriseCourante(req);
    if (!typeValide(req.params.type)) return reply.code(404).send({ erreur: 'Type de fichier inconnu.' });
    const f = cheminFichier(entrepriseId, await fichierExpert(Number(req.params.id), entrepriseId, req.params.type));
    if (!f) return reply.code(404).send({ erreur: 'Fichier introuvable.' });
    const t = fs.readFileSync(f);
    return reply.header('Content-Type', TYPES_MIME[typeFichier(t) ?? 'pdf']).send(t);
  });
  app.delete<ParamsFichier>('/api/experts/:id/fichiers/:type', async (req, reply) => {
    if (!typeValide(req.params.type)) return reply.code(404).send({ erreur: 'Type de fichier inconnu.' });
    const e = await definirFichierExpert(Number(req.params.id), entrepriseCourante(req), req.params.type, null);
    return e ?? reply.code(404).send({ erreur: 'Expert introuvable.' });
  });
}
