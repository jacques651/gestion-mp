// Partie 8 · Routes HTTP des marchés publics
import { changerMercuriale, referencesDossier } from '@backend/services/references-dossier.service';
import { finalisationAutorisee } from '@backend/services/validation.service';
import type { FastifyInstance } from 'fastify';
import type { NouveauMarcheData, NouvelleLigneData, ParametresMarcheData } from '@domain/entities';
import { creerMarche, getMarcheById, majParametresMarche, validerParametres, tronquerChampsMarche, getMarches, validerMarche, verifierDossierMarche } from '@backend/services/marche.service';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { genererLettreSoumission } from '@backend/services/pdf.service';
import { genererBpuPdf, genererDqePdf } from '@backend/services/offre-financiere.service';
import { genererFormulairesPdf } from '@backend/services/formulaires.service';
import { assemblerDossier } from '@backend/services/assemblage.service';
import { DOCUMENTS_GENERES, genererDocumentPdf, type DocumentGenere } from '@backend/services/documents.service';
import { CODES_FORMULAIRES, type CodeFormulaire } from '@domain/utils/formulaires';
import { enregistrerLettre, listerLettres } from '@backend/services/lettres-generees.service';
import { genererDossierComplet } from '@backend/services/dossier.service';
import { appliquerRabaisUniforme, ajouterLigne, listerArticles, listerLignes, marcheDeLEntreprise, modifierLigne, supprimerLigne, validerModificationLigne, validerLigne, verifierLigne } from '@backend/services/lignes.service';

export async function marchesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/marches', async (req) => getMarches(entrepriseCourante(req)));

  // Partie 5 · Lettres de soumission générées par l'entreprise (les plus récentes d'abord)
  app.get('/api/lettres-generees', async (req) => listerLettres(entrepriseCourante(req)));

  app.post<{ Body: Partial<NouveauMarcheData> }>('/api/marches', async (req, reply) => {
    // Partie 3.1 du manuel (conformité) · Troncature automatique avant validation (autorité, numéro, PRM)
    const d = tronquerChampsMarche({ ...(req.body ?? {}) }, req.log);
    const entrepriseId = entrepriseCourante(req);
    const problemes = validerMarche(d);
    if (problemes.length) return reply.code(400).send({ erreur: `Marché invalide : ${problemes.join(', ')}.` });
    // Partie 3.1 du manuel (conformité) · Un marché peut être créé sans aucune ligne (ajoutées ensuite à la main).
    // Toute erreur d'enregistrement est journalisée et renvoyée en 400 avec un message lisible.
    try {
      return reply.code(201).send(await creerMarche(d as NouveauMarcheData, entrepriseId));
    } catch (e) {
      req.log.error({ err: e }, 'Création du marché impossible');
      return reply.code(400).send({ erreur: "Le marché n'a pas pu être enregistré. Vérifiez les champs (longueur, date, montant) puis réessayez." });
    }
  });

  app.get<{ Params: { id: string } }>('/api/marches/:id', async (req, reply) => {
    const detail = await getMarcheById(Number(req.params.id), entrepriseCourante(req));
    if (!detail) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return { ...detail, lignes: await listerLignes(detail.marche.id) };
  });

  // Partie 6 · Paramètres de prix : mercuriale ou prix libres, enveloppe prévisionnelle, coefficients OAB
  app.put<{ Params: { id: string }; Body: ParametresMarcheData }>('/api/marches/:id/parametres', async (req, reply) => {
    const d = req.body ?? {};
    const problemes = validerParametres(d);
    if (problemes.length) return reply.code(400).send({ erreur: `Paramètres invalides : ${problemes.join(', ')}.` });
    const m = await majParametresMarche(Number(req.params.id), entrepriseCourante(req), d);
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return m;
  });

  app.get<{ Params: { id: string } }>('/api/marches/:id/verifier-dossier', async (req, reply) => {
    const r = await verifierDossierMarche(Number(req.params.id), entrepriseCourante(req));
    if (r === 'MARCHE_INTROUVABLE') return reply.code(404).send({ erreur: 'Marché introuvable.' });
    if (r === 'SANS_ENTREPRISE') return reply.code(422).send({ erreur: "Aucune entreprise soumissionnaire n'est liée à ce marché." });
    return r;
  });

  // --- Partie 19.3 : lignes de l'offre financière ---
  type ParamsMarche = { Params: { id: string }; Body: Partial<NouvelleLigneData> };

  /** Vérification en temps réel (aucun enregistrement). */
  app.post<ParamsMarche>('/api/marches/:id/lignes/verifier', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    if (typeof req.body?.prixUnitaireHT !== 'number') return reply.code(400).send({ erreur: 'prixUnitaireHT (nombre) obligatoire.' });
    // Partie 6 · Prix libres : aucun contrôle mercuriale
    if (!m.utiliserMercuriale) return { statut: 'CONFORME', message: 'Prix libre : la mercuriale n’est pas utilisée pour ce marché.', article: null };
    return verifierLigne(req.body, m.epicentre, m.id);
  });

  app.post<ParamsMarche>('/api/marches/:id/lignes', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const d = req.body ?? {};
    const problemes = validerLigne(d);
    if (problemes.length) return reply.code(400).send({ erreur: `Ligne invalide : ${problemes.join(', ')}.` });
    return reply.code(201).send(await ajouterLigne(m.id, m.epicentre, d as NouvelleLigneData, m.utiliserMercuriale));
  });

  // Dossier · documents de référence : DAO du dossier et mercuriale qui a servi de guide
  app.get<{ Params: { id: string } }>('/api/marches/:id/references', async (req, reply) =>
    (await referencesDossier(Number(req.params.id), entrepriseCourante(req))) ?? reply.code(404).send({ erreur: 'Marché introuvable.' }));
  app.put<{ Params: { id: string }; Body: { versionId?: number } }>('/api/marches/:id/mercuriale', async (req, reply) => {
    const v = req.body?.versionId;
    if (v !== undefined && !Number.isInteger(v)) return reply.code(400).send({ erreur: 'Version invalide.' });
    return (await changerMercuriale(Number(req.params.id), entrepriseCourante(req), v)) ?? reply.code(404).send({ erreur: 'Marché ou version introuvable (même épicentre exigé).' });
  });
  app.get<{ Params: { id: string } }>('/api/marches/:id/articles-mercuriale', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    return m ? listerArticles(m.epicentre, m.id) : reply.code(404).send({ erreur: 'Marché introuvable.' });
  });

  // Partie 7 · DQE modifiable sur la page Détail marché
  app.put<{ Params: { id: string; ligneId: string }; Body: Partial<NouvelleLigneData> }>('/api/marches/:id/lignes/:ligneId', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const d = req.body ?? {};
    const problemes = validerModificationLigne(d);
    if (problemes.length) return reply.code(400).send({ erreur: `Ligne invalide : ${problemes.join(', ')}.` });
    const l = await modifierLigne(m.id, Number(req.params.ligneId), d, m.utiliserMercuriale);
    return l ?? reply.code(404).send({ erreur: 'Ligne introuvable.' });
  });

  app.delete<{ Params: { id: string; ligneId: string } }>('/api/marches/:id/lignes/:ligneId', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    if (!m || !(await supprimerLigne(m.id, Number(req.params.ligneId)))) return reply.code(404).send({ erreur: 'Ligne introuvable.' });
    return reply.code(204).send();
  });

  // --- Partie 5 : lettre de soumission du marché (PDF) ---
  // Les coordonnées, la banque et la qualité du signataire viennent de la fiche entreprise (Paramètres)
  type QueryLettre = { validite?: string; lieu?: string; financementExterieur?: string; signataire?: string; qualite?: string; modele?: string; rabais?: string; additifs?: string; date?: string };
  // Partie 5 · Options communes à la lettre et au dossier complet (longueurs bornées comme les colonnes)
  const optionsLettre = (req: { user?: { userId: number } }, q: QueryLettre) => ({
    utilisateurId: req.user!.userId,
    validiteJours: q.validite ? Number(q.validite) : undefined,
    lieu: q.lieu?.slice(0, 80),
    estFinancementExterieur: q.financementExterieur === '1',
    signataireNom: q.signataire?.slice(0, 100),
    qualiteSignataire: q.qualite?.slice(0, 100),
    // Étape 2 · Modèle de lettre, rabais, additifs et date
    modele: (['AUTO', 'MANUEL', 'DPX'].includes(q.modele ?? '') ? q.modele : 'AUTO') as 'AUTO' | 'MANUEL' | 'DPX',
    rabais: q.rabais?.slice(0, 300), additifs: q.additifs?.slice(0, 100), date: q.date?.slice(0, 10),
  });

  // Étape 4 · Dossier final en un seul PDF : ?offre=TECHNIQUE|FINANCIERE&exemplaire=ORIGINAL|COPIE
  // L'en-tête X-Pieces-Manquantes donne le nombre de pages « PIÈCE À JOINDRE » insérées
  app.get<{ Params: { id: string }; Querystring: QueryLettre & { offre?: string; exemplaire?: string } }>('/api/marches/:id/dossier-final.pdf', async (req, reply) => {
    const offre = (req.query.offre ?? 'TECHNIQUE').toUpperCase();
    const exemplaire = (req.query.exemplaire ?? 'ORIGINAL').toUpperCase();
    if (offre !== 'TECHNIQUE' && offre !== 'FINANCIERE') return reply.code(400).send({ erreur: 'Offre : TECHNIQUE ou FINANCIERE.' });
    if (exemplaire !== 'ORIGINAL' && exemplaire !== 'COPIE') return reply.code(400).send({ erreur: 'Exemplaire : ORIGINAL ou COPIE.' });
    // Lot 4 · Le dossier final n'est produit qu'après toutes les validations (si un circuit est configuré)
    const f = await finalisationAutorisee(Number(req.params.id), entrepriseCourante(req));
    if (!f.ok) return reply.code(409).send({ erreur: f.raison });
    const r = await assemblerDossier(Number(req.params.id), entrepriseCourante(req), offre, exemplaire, optionsLettre(req, req.query),
      { emplacements: (req.query as Record<string, string | undefined>).emplacements === '1' });
    if (!r.ok) return reply.code(r.statut).send({ erreur: r.erreur });
    return reply.header('Content-Type', 'application/pdf').header('X-Pieces-Manquantes', String(r.manques.length))
      .header('Content-Disposition', `attachment; filename="${r.nomFichier}"`).send(r.pdf);
  });

  // Documents rédigés par l'entreprise, générés : engagement de déontologie, procuration, méthodologie, planning
  app.get<{ Params: { id: string; code: string }; Querystring: { lieu?: string; date?: string } }>('/api/marches/:id/documents/:code.pdf', async (req, reply) => {
    const code = req.params.code.toUpperCase();
    if (!(DOCUMENTS_GENERES as readonly string[]).includes(code)) return reply.code(400).send({ erreur: 'Document inconnu.' });
    const pdf = await genererDocumentPdf(Number(req.params.id), entrepriseCourante(req), code as DocumentGenere, { lieu: req.query.lieu?.slice(0, 80), date: req.query.date?.slice(0, 10) });
    if (!pdf) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="${code.toLowerCase()}-${req.params.id}.pdf"`).send(pdf);
  });

  // Étape 3 · Formulaires de l'entreprise sur papier en-tête : tous (formulaires.pdf) ou un seul (?code=LITIGES)
  app.get<{ Params: { id: string }; Querystring: { code?: string; lieu?: string; date?: string } }>('/api/marches/:id/formulaires.pdf', async (req, reply) => {
    const code = req.query.code?.toUpperCase();
    if (code && !(CODES_FORMULAIRES as readonly string[]).includes(code)) return reply.code(400).send({ erreur: 'Formulaire inconnu.' });
    const pdf = await genererFormulairesPdf(Number(req.params.id), entrepriseCourante(req), code ? [code as CodeFormulaire] : CODES_FORMULAIRES,
      { lieu: req.query.lieu?.slice(0, 80), date: req.query.date?.slice(0, 10) });
    if (!pdf) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="formulaires-${(code ?? 'entreprise').toLowerCase()}-${req.params.id}.pdf"`).send(pdf);
  });

  // Étape 2 · DQE et BPU au format des dossiers réels (PDF)
  for (const [chemin, generer, nom] of [['dqe', genererDqePdf, 'DQE'], ['bpu', genererBpuPdf, 'BPU']] as const) {
    app.get<{ Params: { id: string }; Querystring: QueryLettre }>(`/api/marches/:id/${chemin}.pdf`, async (req, reply) => {
      const o = optionsLettre(req, req.query);
      const r = await generer(Number(req.params.id), entrepriseCourante(req), { lieu: o.lieu, date: o.date, signataireNom: o.signataireNom, qualiteSignataire: o.qualiteSignataire, estFinancementExterieur: o.estFinancementExterieur });
      if (!r.ok) return reply.code(r.statut).send({ erreur: r.erreur });
      return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="${nom}-${req.params.id}.pdf"`).send(r.pdf);
    });
  }
  app.get<{ Params: { id: string }; Querystring: QueryLettre }>('/api/marches/:id/lettre-soumission', async (req, reply) => {
    const q = req.query;
    const o = optionsLettre(req, q);
    const r = await genererLettreSoumission(Number(req.params.id), entrepriseCourante(req), o);
    if (!r.ok) return reply.code(r.statut).send({ erreur: r.erreur });
    // Partie 5 · La lettre générée est inscrite au journal (page « Lettres »)
    await enregistrerLettre(Number(req.params.id), entrepriseCourante(req), o, r.totalTTC);
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="lettre-soumission-${req.params.id}.pdf"`)
      .send(r.pdf);
  });

  // --- Partie 10 du manuel (Checklist) : dossier complet, enveloppes A, B, C (ZIP) ---
  app.get<{ Params: { id: string }; Querystring: QueryLettre }>('/api/marches/:id/dossier-complet', async (req, reply) => {
    const q = req.query;
    const r = await genererDossierComplet(Number(req.params.id), entrepriseCourante(req), optionsLettre(req, q));
    if (!r.ok) return reply.code(r.statut).send({ erreur: r.erreur });
    return reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename="${r.nomFichier}"`)
      .send(r.zip);
  });

  // --- Partie 6.3 du manuel : rabais uniforme sur l'ensemble du DQE ---
  app.post<{ Params: { id: string }; Body: { rabaisPct?: number } }>('/api/marches/:id/lignes/rabais', async (req, reply) => {
    const m = await marcheDeLEntreprise(Number(req.params.id), entrepriseCourante(req));
    if (!m) return reply.code(404).send({ erreur: 'Marché introuvable.' });
    const pct = req.body?.rabaisPct;
    if (typeof pct !== 'number' || !Number.isFinite(pct) || pct <= 0 || pct >= 100) {
      return reply.code(400).send({ erreur: 'rabaisPct doit être un pourcentage strictement entre 0 et 100.' });
    }
    return appliquerRabaisUniforme(m.id, pct);
  });
}
