// Partie 10 du manuel (Checklist) · Données requises : statut de chaque élément du dossier de l'entreprise connectée
import type { FastifyInstance } from 'fastify';
import { aujourdhuiISO } from '@domain/rules/secop.rules';
import { etatDonneesRequises } from '@domain/rules/donnees-requises.rules';
import { entrepriseCourante } from '@backend/middlewares/auth.middleware';
import { getMarches } from '@backend/services/marche.service';
import { listerVersions } from '@backend/services/mercuriale.service';
import { listerPieces } from '@backend/services/secop.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { listerExperts } from '@backend/services/experts.service';
import { listerSimilaires } from '@backend/services/references.service';

export async function donneesRequisesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/donnees-requises', async (req) => {
    const entrepriseId = entrepriseCourante(req);
    // Isolation : uniquement les marchés, pièces et la fiche de l'entreprise de l'utilisateur
    const [marches, versions, pieces, entreprise, lesExperts, references] = await Promise.all([
      getMarches(entrepriseId), listerVersions(), listerPieces(entrepriseId), getEntreprise(entrepriseId), listerExperts(entrepriseId), listerSimilaires(entrepriseId),
    ]);
    // Référence : le marché le plus récent (épicentre, année de sa date limite), sinon Ouagadougou et l'année en cours
    const recent = [...marches].sort((a, b) => (b.dateLimiteDepot ?? '').localeCompare(a.dateLimiteDepot ?? ''))[0];
    return etatDonneesRequises({
      nombreMarches: marches.length,
      epicentreReference: recent?.epicentreExecution ?? 'OUAGADOUGOU',
      annee: recent?.dateLimiteDepot ? new Date(recent.dateLimiteDepot).getFullYear() : new Date().getFullYear(),
      versionsMercuriale: versions,
      pieces,
      dateReference: aujourdhuiISO(),
      entreprise,
      nombreExperts: lesExperts.length,
      nombreReferences: references.length,
    });
  });
}
