// Partie 5 du manuel · Paramètres de l'entreprise de l'utilisateur connecté
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import fs from 'node:fs';
import { ErreurIfuDejaUtilise, getEntreprise, majEntreprise, validerMiseAJour, type MiseAJourEntreprise } from '@backend/services/entreprise.service';
import { cheminLogo, enregistrerLogo, supprimerLogo, TAILLE_MAX_LOGO } from '@backend/services/logo.service';

export async function entrepriseRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/entreprise', async (req, reply) => {
    const e = await getEntreprise(entrepriseCourante(req));
    return e ?? reply.code(404).send({ erreur: 'Entreprise introuvable.' });
  });

  app.put<{ Body: MiseAJourEntreprise }>('/api/entreprise', async (req, reply) => {
    const d = req.body ?? {};
    const problemes = validerMiseAJour(d);
    if (problemes.length) return reply.code(400).send({ erreur: `Champs invalides : ${problemes.join(', ')}.` });
    try {
      return await majEntreprise(entrepriseCourante(req), d);
    } catch (e) {
      // Partie 5 · IFU déjà pris par une autre entreprise : 409 avec un message clair
      if (e instanceof ErreurIfuDejaUtilise) return reply.code(409).send({ erreur: e.message });
      throw e;
    }
  });

  // Partie 5 · Logo de l'entreprise (PNG ou JPG, 1 Mo maximum)
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX_LOGO + 1, files: 1 } });
  }
  app.post('/api/entreprise/logo', async (req, reply) => {
    if (!req.isMultipart()) return reply.code(400).send({ erreur: 'Envoyez le logo en multipart/form-data (champ « logo »).' });
    let tampon: Buffer | null = null;
    try {
      const partie = await req.file();
      if (partie) { tampon = await partie.toBuffer(); if (partie.file.truncated) return reply.code(413).send({ erreur: 'Logo trop volumineux (1 Mo maximum).' }); }
    } catch (e) {
      if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ erreur: 'Logo trop volumineux (1 Mo maximum).' });
      return reply.code(400).send({ erreur: 'Envoi du logo interrompu ou invalide.' });
    }
    if (!tampon?.length) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    const probleme = enregistrerLogo(entrepriseCourante(req), tampon);
    if (probleme) return reply.code(probleme.includes('volumineux') ? 413 : 415).send({ erreur: probleme });
    return getEntreprise(entrepriseCourante(req));
  });
  app.get('/api/entreprise/logo', async (req, reply) => {
    const f = cheminLogo(entrepriseCourante(req));
    if (!f) return reply.code(404).send({ erreur: 'Aucun logo.' });
    return reply.header('Content-Type', f.endsWith('.png') ? 'image/png' : 'image/jpeg').header('Cache-Control', 'no-store').send(fs.readFileSync(f));
  });
  app.delete('/api/entreprise/logo', async (req, reply) => {
    supprimerLogo(entrepriseCourante(req));
    return reply.code(204).send();
  });
}
