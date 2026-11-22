// Partie 5 du manuel · Journal des lettres de soumission générées, propre à chaque entreprise
import { and, desc, eq } from 'drizzle-orm';
import type { LettreGeneree } from '@domain/entities';
import { db } from '@backend/db/index';
import { lettresGenerees, marches } from '@backend/db/schema';
import type { OptionsLettre } from '@backend/services/pdf.service';

/** Inscrit une lettre générée (paramètres retenus, pour pouvoir la retélécharger à l'identique). */
export async function enregistrerLettre(marcheId: number, entrepriseId: number, o: OptionsLettre, totalTTC: number): Promise<void> {
  await db.insert(lettresGenerees).values({
    marcheId, entrepriseId,
    validiteJours: o.validiteJours && o.validiteJours > 0 ? Math.round(o.validiteJours) : 90,
    lieu: o.lieu?.trim() || 'Ouagadougou',
    signataireNom: o.signataireNom?.trim() || null,
    qualiteSignataire: o.qualiteSignataire?.trim() || null,
    financementExterieur: !!o.estFinancementExterieur,
    totalTTC: String(totalTTC),
  });
}

/** Lettres de l'entreprise uniquement (isolation), les plus récentes d'abord, 200 au plus. */
export async function listerLettres(entrepriseId: number): Promise<LettreGeneree[]> {
  const r = await db.select({
    id: lettresGenerees.id, marcheId: lettresGenerees.marcheId, numeroDao: marches.numeroDao, objetMarche: marches.objetMarche,
    validiteJours: lettresGenerees.validiteJours, lieu: lettresGenerees.lieu, signataireNom: lettresGenerees.signataireNom,
    qualiteSignataire: lettresGenerees.qualiteSignataire, financementExterieur: lettresGenerees.financementExterieur,
    totalTTC: lettresGenerees.totalTTC, creeLe: lettresGenerees.createdAt,
  }).from(lettresGenerees)
    .innerJoin(marches, and(eq(marches.id, lettresGenerees.marcheId), eq(marches.entrepriseId, entrepriseId)))
    .where(eq(lettresGenerees.entrepriseId, entrepriseId))
    .orderBy(desc(lettresGenerees.id))
    .limit(200);
  return r.map((l) => ({ ...l, totalTTC: Number(l.totalTTC), creeLe: (l.creeLe ?? new Date()).toISOString() }));
}
