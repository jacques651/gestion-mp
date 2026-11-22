// Partie 7 — Routes HTTP : entreprises et pièces SECOP
import fs from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { TYPES_PIECE, type TypePiece } from '@domain/entities';
import {
  ajouterPiece, cheminFichierPiece, listerEntreprises, listerPieces, supprimerPiece,
} from '@backend/services/secop.service';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';

const TAILLE_MAX_PDF = 10 * 1024 * 1024; // 10 Mo
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const estDate = (s: string) => DATE_ISO.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

export async function secopRoutes(app: FastifyInstance): Promise<void> {
  // Le plugin multipart est déjà enregistré par mercurialeRoutes ; on le réutilise s'il est présent.
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX_PDF, files: 1 } });
  }

  // --- Entreprises ---
  // Partie 22 — Chaque utilisateur ne voit que sa propre entreprise
  app.get('/api/entreprises', async (req) => listerEntreprises(entrepriseCourante(req)));

  // L'entreprise est créée à l'inscription : pas de création libre (isolation des données)
  app.post('/api/entreprises', async (_req, reply) =>
    reply.code(403).send({ erreur: "L'entreprise est créée lors de l'inscription du compte." }));

  // --- Pièces ---
  // Une autre entreprise que la sienne répond 404 (on ne révèle pas son existence)
  app.get<{ Params: { id: string } }>('/api/entreprises/:id/pieces', async (req, reply) => {
    const id = Number(req.params.id);
    if (id !== entrepriseCourante(req)) return reply.code(404).send({ erreur: 'Entreprise introuvable.' });
    return listerPieces(id);
  });

  // multipart : typePiece, numeroAttestation, dateDelivrance, dateExpiration, fichier (PDF facultatif)
  app.post<{ Params: { id: string } }>('/api/entreprises/:id/pieces', async (req, reply) => {
    const id = Number(req.params.id);
    if (id !== entrepriseCourante(req)) return reply.code(404).send({ erreur: 'Entreprise introuvable.' });
    if (!req.isMultipart()) return reply.code(400).send({ erreur: 'Requête multipart/form-data attendue.' });

    const champs: Record<string, string> = {};
    let pdf: Buffer | undefined;
    try {
      for await (const partie of req.parts()) {
        if (partie.type === 'file') {
          const tampon = await partie.toBuffer();
          if (tampon.length === 0) continue; // champ fichier laissé vide
          // Vérification de la signature PDF (pas seulement de l'extension)
          if (tampon.subarray(0, 5).toString() !== '%PDF-') return reply.code(400).send({ erreur: 'Le fichier joint doit être un PDF.' });
          pdf = tampon;
        } else {
          champs[partie.fieldname] = String(partie.value ?? '').trim();
        }
      }
    } catch (e) {
      if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ erreur: 'PDF trop volumineux (10 Mo maximum).' });
      return reply.code(400).send({ erreur: 'Envoi interrompu ou invalide.' });
    }

    const problemes: string[] = [];
    if (!TYPES_PIECE.includes(champs.typePiece as TypePiece)) problemes.push(`typePiece (attendu : ${TYPES_PIECE.join(', ')})`);
    if (!estDate(champs.dateExpiration ?? '')) problemes.push('dateExpiration');
    if (champs.dateDelivrance && !estDate(champs.dateDelivrance)) problemes.push('dateDelivrance');
    if (champs.dateDelivrance && estDate(champs.dateExpiration ?? '') && champs.dateDelivrance > champs.dateExpiration) {
      problemes.push("dateDelivrance postérieure à l'expiration");
    }
    if (problemes.length) return reply.code(400).send({ erreur: `Champs invalides : ${problemes.join(', ')}.` });

    return ajouterPiece(id, {
      typePiece: champs.typePiece as TypePiece,
      numeroAttestation: champs.numeroAttestation,
      dateDelivrance: champs.dateDelivrance,
      dateExpiration: champs.dateExpiration,
    }, pdf);
  });

  app.delete<{ Params: { id: string } }>('/api/pieces/:id', async (req, reply) => {
    const ok = await supprimerPiece(Number(req.params.id), entrepriseCourante(req));
    return ok ? reply.code(204).send() : reply.code(404).send({ erreur: 'Pièce introuvable.' });
  });

  app.get<{ Params: { id: string } }>('/api/pieces/:id/fichier', async (req, reply) => {
    const chemin = await cheminFichierPiece(Number(req.params.id), entrepriseCourante(req));
    if (!chemin || !fs.existsSync(chemin)) return reply.code(404).send({ erreur: 'Aucun PDF pour cette pièce.' });
    return reply.header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `inline; filename="piece-${req.params.id}.pdf"`)
      .send(fs.createReadStream(chemin));
  });
}
