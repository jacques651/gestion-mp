// Partie 13.4 · Route d'import de la mercuriale officielle (multipart/form-data)
import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { apercuMercuriale, consulterMercuriale, ErreurMercuriale, importerMercuriale, listerVersions } from '@backend/services/mercuriale.service';
import { verifierRole } from '@backend/middlewares/auth.middleware';
import { listerArticles } from '@backend/services/lignes.service';

const TAILLE_MAX = 50 * 1024 * 1024; // 50 Mo : mercuriales officielles PDF souvent lourdes
const EXTENSIONS = ['xlsx', 'csv', 'pdf'];

export async function mercurialeRoutes(app: FastifyInstance): Promise<void> {
  await app.register(multipart, { limits: { fileSize: TAILLE_MAX, files: 1, fields: 10 } });

  // Partie 19.3 · Articles d'un épicentre (sélecteur de la saisie des lignes)
  app.get<{ Querystring: { epicentre?: string } }>('/api/mercuriale/articles', async (req, reply) => {
    const epicentre = String(req.query.epicentre ?? '').trim();
    if (!epicentre) return reply.code(400).send({ erreur: 'Paramètre epicentre obligatoire.' });
    return listerArticles(epicentre);
  });

  // Partie 13.4 · Mercuriales disponibles (épicentre + année)
  app.get('/api/mercuriale/versions', async () => listerVersions());

  // Partie 13.4 · Consultation d'UNE mercuriale : épicentre et année obligatoires, recherche et catégorie facultatives
  app.get<{ Querystring: { epicentre?: string; annee?: string; q?: string; categorie?: string; version?: string } }>('/api/mercuriale/consulter', async (req, reply) => {
    const epicentre = String(req.query.epicentre ?? '').trim();
    const annee = Number(req.query.annee);
    if (!epicentre || !Number.isInteger(annee)) return reply.code(400).send({ erreur: 'Paramètres epicentre et annee obligatoires.' });
    // Historique · ?version=ID pour consulter une version précise (sinon la plus récente de l'année)
    const version = Number(req.query.version);
    return consulterMercuriale(epicentre, annee, String(req.query.q ?? ''), String(req.query.categorie ?? ''), Number.isInteger(version) && version > 0 ? version : undefined);
  });

  // Partie 13.4 · Aperçu avant import : colonnes reconnues et premières lignes, aucun enregistrement
  app.post('/api/mercuriale/apercu', { preHandler: verifierRole(['ADMIN']) }, async (req, reply) => {
    if (!req.isMultipart()) return reply.code(400).send({ erreur: 'Requête multipart/form-data attendue.' });
    let tampon: Buffer | null = null;
    let nomFichier = '';
    try {
      for await (const partie of req.parts()) {
        if (partie.type === 'file') {
          nomFichier = partie.filename;
          tampon = await partie.toBuffer();
          if (partie.file.truncated) return reply.code(413).send({ erreur: 'Fichier trop volumineux (50 Mo maximum).' });
        }
      }
    } catch (e) {
      if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ erreur: 'Fichier trop volumineux (50 Mo maximum).' });
      return reply.code(400).send({ erreur: 'Envoi du fichier interrompu ou invalide.' });
    }
    if (!tampon || !nomFichier) return reply.code(400).send({ erreur: 'Fichier manquant.' });
    if (!EXTENSIONS.includes(nomFichier.toLowerCase().split('.').pop() ?? '')) return reply.code(400).send({ erreur: 'Format non accepté (.xlsx, .csv ou .pdf).' });
    try {
      return await apercuMercuriale(tampon, nomFichier);
    } catch (e) {
      if (e instanceof ErreurMercuriale) return reply.code(422).send({ erreur: e.message });
      return reply.code(422).send({ erreur: 'Fichier illisible : vérifiez qu\'il s\'agit bien d\'un .xlsx, .csv ou .pdf valide.' });
    }
  });

  // Partie 22 · La mercuriale est un référentiel commun : seul un ADMIN peut l'importer
  app.post('/api/mercuriale/import', { preHandler: verifierRole(['ADMIN']) }, async (req, reply) => {
    if (!req.isMultipart()) {
      return reply.code(400).send({ erreur: 'Requête multipart/form-data attendue.' });
    }

    let tampon: Buffer | null = null;
    let nomFichier = '';
    const champs: Record<string, string> = {};

    // Lecture des parties (fichier + champs texte), dans n'importe quel ordre
    try {
    for await (const partie of req.parts()) {
      if (partie.type === 'file') {
        nomFichier = partie.filename;
        tampon = await partie.toBuffer();
        if (partie.file.truncated) {
          return reply.code(413).send({ erreur: 'Fichier trop volumineux (50 Mo maximum).' });
        }
      } else {
        champs[partie.fieldname] = String(partie.value ?? '').trim();
      }
    }
    } catch (e) {
      // Dépassement de la limite de 10 Mo (ou flux interrompu)
      const code = (e as { code?: string }).code;
      if (code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ erreur: 'Fichier trop volumineux (50 Mo maximum).' });
      return reply.code(400).send({ erreur: 'Envoi du fichier interrompu ou invalide.' });
    }

    // Validation des paramètres
    const epicentre = (champs.epicentre ?? '').toUpperCase();
    const anneeVersion = Number(champs.anneeVersion);
    const problemes: string[] = [];
    if (!tampon || !nomFichier) problemes.push('fichier manquant');
    else if (!EXTENSIONS.includes(nomFichier.toLowerCase().split('.').pop() ?? '')) problemes.push('format non accepté (.xlsx, .csv ou .pdf)');
    if (!epicentre) problemes.push('epicentre manquant');
    if (!Number.isInteger(anneeVersion) || anneeVersion < 2000 || anneeVersion > 2100) problemes.push('anneeVersion invalide');
    if (problemes.length) return reply.code(400).send({ erreur: `Requête invalide : ${problemes.join(', ')}.` });

    try {
      return await importerMercuriale(tampon!, nomFichier, epicentre, anneeVersion);
    } catch (e) {
      // Partie 13.4 · Fichier d'une autre mercuriale : refusé, rien n'est enregistré
      if (e instanceof ErreurMercuriale) return reply.code(422).send({ erreur: e.message });
      throw e;
    }
  });
}
