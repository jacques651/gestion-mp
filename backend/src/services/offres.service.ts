// Partie 19.2 — Service de vérification d'une ligne d'offre financière
import { conditionEnVigueur } from '@backend/services/mercuriale.service';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { mercurialePrix, type MercurialePrix } from '@backend/db/schema';
import { verifierPrixMercuriale } from '@domain/rules/mercuriale.rules';
import type { ArticleMercuriale } from '@domain/entities';

/** Convertit une ligne DB (numeric → string) en entité métier (number). */
function versArticleMetier(l: MercurialePrix): ArticleMercuriale {
  return {
    id: l.id,
    codeArticle: l.codeArticle,
    designation: l.designation,
    unite: l.unite,
    epicentre: l.epicentre,
    anneeVersion: l.anneeVersion,
    prixMinimum: Number(l.prixMinimum),
    prixMoyen: Number(l.prixMoyen),
    prixMaximum: Number(l.prixMaximum),
  };
}

export async function verifierLigneOffre(prixSaisi: number, codeArticle: string, epicentre: string) {
  // Historique · article de la mercuriale en vigueur de l'épicentre
  const [ligne] = await db
    .select()
    .from(mercurialePrix)
    .where(and(eq(mercurialePrix.codeArticle, codeArticle), await conditionEnVigueur(epicentre)))
    .limit(1);

  const article = ligne ? versArticleMetier(ligne) : undefined;
  const { statut, message } = verifierPrixMercuriale(prixSaisi, article);
  return { statut, message, article: article ?? null };
}
