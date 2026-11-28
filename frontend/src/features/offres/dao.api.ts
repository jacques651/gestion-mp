// Partie 3.1 du manuel (conformité) · Client HTTP : analyse d'un DAO (PDF natif, ou scanné avec OCR)
import type { ResultatAnalyseDao } from '@domain/entities';
import { lireJson } from '@frontend/lib/http';

/**
 * ocr = false : mode natif seul (le serveur répond SCAN_DETECTE si le PDF est un scan).
 * ocr = true : bascule OCR autorisée (10 à 30 secondes par page sur un poste ordinaire).
 */
export function analyserDao(fichier: File, ocr: boolean, images = false): Promise<ResultatAnalyseDao> {
  const donnees = new FormData();
  donnees.append('fichier', fichier);
  return fetch(`/api/dao/analyser?ocr=${ocr ? 1 : 0}${images ? '&images=1' : ''}`, { method: 'POST', body: donnees }).then((r) => lireJson<ResultatAnalyseDao>(r));
}
