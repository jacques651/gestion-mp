// Partie 5 du manuel · Paramètres de l'entreprise de l'utilisateur connecté
import { TYPES_SIGNATURE, cheminSignature, enregistrerSignature, supprimerSignature, type TypeSignature } from '@backend/services/signature.service';
import type { FastifyInstance } from 'fastify';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import fs from 'node:fs';
import { eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { entreprises } from '@backend/db/schema';
import { CODES_TEXTES, lireTextesTypes, type CodeTexte } from '@domain/utils/textes-types';
import { ErreurIfuDejaUtilise, getEntreprise, majEntreprise, validerMiseAJour, type MiseAJourEntreprise } from '@backend/services/entreprise.service';
import { cheminLogo, enregistrerLogo, supprimerLogo, TAILLE_MAX_LOGO } from '@backend/services/logo.service';

export async function entrepriseRoutes(app: FastifyInstance): Promise<void> {
  // Dossier modèle · textes types de l'entreprise (texte par défaut tant qu'il n'est pas modifié ; vide : retour au défaut)
  app.get('/api/entreprise/textes-types', async (req) => lireTextesTypes((await db.select({ t: entreprises.textesTypes }).from(entreprises).where(eq(entreprises.id, entrepriseCourante(req))))[0]?.t));
  app.put<{ Body: Partial<Record<CodeTexte, string>> }>('/api/entreprise/textes-types', async (req, reply) => {
    const b = req.body ?? {};
    const propre = Object.fromEntries(CODES_TEXTES.filter((c) => typeof b[c] === 'string').map((c) => [c, b[c]!.slice(0, 60000)]));
    if (!Object.keys(propre).length) return reply.code(400).send({ erreur: 'Aucun texte.' });
    const ent = entrepriseCourante(req);
    const actuel = (await db.select({ t: entreprises.textesTypes }).from(entreprises).where(eq(entreprises.id, ent)))[0]?.t;
    let v: Record<string, string> = {};
    try { v = actuel ? JSON.parse(actuel) : {}; } catch { v = {}; }
    await db.update(entreprises).set({ textesTypes: JSON.stringify({ ...v, ...propre }) }).where(eq(entreprises.id, ent));
    return lireTextesTypes(JSON.stringify({ ...v, ...propre }));
  });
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

  // Lot 3 · Signature et cachet (PNG ou JPG, 1 Mo maximum), apposés sur le dossier final validé
  app.post<{ Params: { type: string } }>('/api/entreprise/signature/:type', async (req, reply) => {
    const type = req.params.type as TypeSignature;
    if (!TYPES_SIGNATURE.includes(type)) return reply.code(404).send({ erreur: 'Type attendu : signature ou cachet.' });
    if (!req.isMultipart()) return reply.code(400).send({ erreur: 'Envoyez l’image en multipart/form-data.' });
    let tampon: Buffer | null = null;
    try {
      const partie = await req.file();
      if (partie) { tampon = await partie.toBuffer(); if (partie.file.truncated) return reply.code(413).send({ erreur: 'Image trop volumineuse (1 Mo maximum).' }); }
    } catch (e) {
      if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ erreur: 'Image trop volumineuse (1 Mo maximum).' });
      return reply.code(400).send({ erreur: 'Envoi interrompu ou invalide.' });
    }
    if (!tampon?.length) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    const probleme = enregistrerSignature(entrepriseCourante(req), type, tampon);
    if (probleme) return reply.code(probleme.includes('volumineuse') ? 413 : 415).send({ erreur: probleme });
    return reply.code(201).send({ signature: !!cheminSignature(entrepriseCourante(req), 'signature'), cachet: !!cheminSignature(entrepriseCourante(req), 'cachet') });
  });
  app.get('/api/entreprise/signature', async (req) => ({ signature: !!cheminSignature(entrepriseCourante(req), 'signature'), cachet: !!cheminSignature(entrepriseCourante(req), 'cachet') }));
  app.get<{ Params: { type: string } }>('/api/entreprise/signature/:type', async (req, reply) => {
    const type = req.params.type as TypeSignature;
    const f = TYPES_SIGNATURE.includes(type) ? cheminSignature(entrepriseCourante(req), type) : null;
    if (!f) return reply.code(404).send({ erreur: 'Aucune image.' });
    return reply.header('Content-Type', f.endsWith('.png') ? 'image/png' : 'image/jpeg').header('Cache-Control', 'no-store').send(fs.readFileSync(f));
  });
  app.delete<{ Params: { type: string } }>('/api/entreprise/signature/:type', async (req, reply) => {
    const type = req.params.type as TypeSignature;
    if (!TYPES_SIGNATURE.includes(type)) return reply.code(404).send({ erreur: 'Type attendu : signature ou cachet.' });
    supprimerSignature(entrepriseCourante(req), type);
    return reply.code(204).send();
  });
}
