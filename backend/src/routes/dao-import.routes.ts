// Partie 3.1 du manuel (conformité) · Route d'analyse d'un DAO (PDF natif, ou scanné avec OCR)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { extraireDaoNatif, extraireDaoDocx, ErreurDao } from '@backend/services/dao-import.service';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { enregistrerFichier } from '@backend/services/fichiers.service';
import { enregistrerDaoImporte } from '@backend/services/historique-fichiers.service';

const TAILLE_MAX = 20 * 1024 * 1024; // 20 Mo : un DAO complet peut compter plusieurs dizaines de pages

export async function daoImportRoutes(app: FastifyInstance): Promise<void> {
  if (!app.hasContentTypeParser('multipart/form-data')) {
    await app.register((await import('@fastify/multipart')).default, { limits: { fileSize: TAILLE_MAX, files: 1 } });
  }

  // Partie 3.1 du manuel (conformité) · « ?ocr=0 » : mode natif seul, renvoie le code SCAN_DETECTE si le PDF est un scan
  // (le client relance alors avec « ?ocr=1 » en affichant la progression de l'OCR). Sans paramètre : bascule automatique.
  app.post<{ Querystring: { ocr?: string; images?: string } }>('/api/dao/analyser', async (req, reply) => {
    if (!req.isMultipart()) return reply.code(400).send({ erreur: 'Envoyez le DAO en multipart/form-data (champ « fichier »).' });

    let tampon: Buffer | null = null;
    let partieNom = 'dao';
    try {
      const partie = await req.file();
      if (partie) { tampon = await partie.toBuffer(); partieNom = partie.filename ?? 'dao'; }
    } catch (e) {
      if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ erreur: 'Fichier trop volumineux (20 Mo maximum).' });
      return reply.code(400).send({ erreur: 'Envoi du fichier interrompu ou invalide.' });
    }
    if (!tampon?.length) return reply.code(400).send({ erreur: 'Aucun fichier reçu.' });
    // Archives · Le DAO d'origine est conservé dans les fichiers de l'entreprise, puis rattaché au marché créé
    const nomOrigine = partieNom.slice(0, 150);
    const conserver = async <T extends object>(r: T, t: Buffer): Promise<T & { fichierDao?: string; nomFichierDao?: string }> => {
      // Conservation facultative : jamais d'échec d'analyse à cause d'elle (utilisateur absent, disque plein…)
      try {
        const f = enregistrerFichier(entrepriseCourante(req), 'dao', t, { tailleMax: TAILLE_MAX, docx: true });
        if (!('nom' in f)) return r;
        // Historique des fichiers : chaque DAO importé reste consultable, même sans marché créé
        await enregistrerDaoImporte(entrepriseCourante(req), f.nom, nomOrigine, (r as { metadonnees?: { numeroDao?: string } }).metadonnees?.numeroDao ?? null);
        return { ...r, fichierDao: f.nom, nomFichierDao: nomOrigine };
      } catch { return r; }
    };
    // Partie 3.1 · Document Word (.docx, signature ZIP « PK ») : lecture directe
    if (tampon.subarray(0, 2).toString() === 'PK') {
      try { return conserver(await extraireDaoDocx(tampon), tampon); } catch (e) {
        if (e instanceof ErreurDao) return reply.code(e.statusCode).send({ erreur: e.message, code: e.code });
        throw e;
      }
    }
    // Vérification de la signature PDF (pas seulement de l'extension)
    if (tampon.subarray(0, 5).toString() !== '%PDF-') return reply.code(422).send({ erreur: "Le fichier n'est ni un PDF ni un document Word (.docx)." });

    // Fichier temporaire au nom généré par le serveur, supprimé après l'analyse
    const temporaire = path.join(os.tmpdir(), `gmp-dao-${crypto.randomUUID()}.pdf`);
    fs.writeFileSync(temporaire, tampon, { mode: 0o600 });
    try {
      // Priorité 3 · « ?images=1 » : lit aussi par OCR le texte des images du DAO natif
      return conserver(await extraireDaoNatif(temporaire, { ocr: req.query.ocr !== '0', ocrImages: req.query.images === '1' }), tampon);
    } catch (e) {
      if (e instanceof ErreurDao) return reply.code(e.statusCode).send({ erreur: e.message, code: e.code });
      throw e;
    } finally {
      fs.rmSync(temporaire, { force: true });
    }
  });
}
