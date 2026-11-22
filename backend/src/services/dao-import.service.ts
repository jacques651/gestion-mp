// Partie 3.1 du manuel (conformité) · Import d'un DAO avec OpenDataLoader PDF
// Mode natif Java par défaut (rapide, hors-ligne). OCR hybride (serveur Python, port 5002) uniquement pour les scans.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { convert } from '@opendataloader/pdf';
import type { ResultatAnalyseDao } from '@domain/entities';
import { nettoyerTexte } from '@domain/utils/texte';
import { extraireMetadonnees, lignesDuTableau, trouverTableaux } from '@backend/services/dao-parser';

export type CodeErreurDao = 'SCAN_DETECTE' | 'OCR_INDISPONIBLE' | 'OCR_ECHEC';

export class ErreurDao extends Error {
  constructor(message: string, public statusCode: 422 | 500 | 503, public code?: CodeErreurDao) { super(message); }
}

/** Adresse du serveur hybride OCR (choix 3 de GESTION_MP.bat : module du kit portable, ou image Docker avec OCR). */
export const urlOcr = () => process.env.OCR_URL ?? 'http://127.0.0.1:5002';
// Un scan de plusieurs dizaines de pages peut demander quelques minutes sur un poste sans carte graphique
const DELAI_OCR_MS = Number(process.env.OCR_TIMEOUT_MS ?? 300_000);

// Partie 3.1 · Le choix 3 de GESTION_MP.bat installe l'OCR (image Docker avec OCR, ou module Python du kit portable)
export const MESSAGE_OCR_ABSENT = 'Ce DAO est un scan. Installez le module OCR avec GESTION_MP.bat (option 3).';

/** Vrai si le serveur hybride répond sur /health (attente courte : il est local). */
export async function ocrDisponible(url = urlOcr()): Promise<boolean> {
  try {
    const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

/** Texte utile (images Markdown retirées) : moins de 20 caractères signifie un PDF scanné. */
const estScan = (texte: string) => texte.replace(/!\[[^\]]*]\([^)]*\)/g, '').trim().length < 20;

/** Conversion OpenDataLoader → texte Markdown et JSON. Mode natif, ou hybride (OCR) si « ocr » est vrai. */
async function convertir(filePath: string, sortie: string, ocr: boolean): Promise<{ texte: string; json: { kids?: unknown } }> {
  try {
    await convert([filePath], {
      outputDir: sortie, format: 'markdown,json', quiet: true, imageOutput: 'off',
      // Partie 3.1 du manuel (conformité) · OCR : toutes les pages vont au serveur hybride. Le français (« fr ») et
      // l'OCR forcé sont réglés au lancement du serveur (--force-ocr --ocr-lang fr,en), pas dans la requête.
      ...(ocr ? { hybrid: 'docling-fast', hybridMode: 'full', hybridUrl: urlOcr(), hybridTimeout: String(DELAI_OCR_MS) } : {}),
    });
  } catch (e) {
    const msg = (e as Error).message;
    if (/java.*not found/i.test(msg)) throw new ErreurDao("Le moteur d'analyse (Java) est introuvable sur le serveur.", 500);
    if (ocr) throw new ErreurDao("L'OCR de ce scan a échoué (délai dépassé ou serveur OCR arrêté). Réessayez, ou saisissez ce marché manuellement.", 503, 'OCR_ECHEC');
    throw new ErreurDao('Ce fichier ne peut pas être lu comme un PDF (fichier endommagé ou protégé par mot de passe).', 422);
  }
  const base = path.basename(filePath, path.extname(filePath));
  return {
    texte: nettoyerTexte(fs.readFileSync(path.join(sortie, `${base}.md`), 'utf8')),
    json: JSON.parse(fs.readFileSync(path.join(sortie, `${base}.json`), 'utf8')),
  };
}

export type OptionsDao = { /** Autorise la bascule vers l'OCR si le PDF est un scan (sinon erreur SCAN_DETECTE). */ ocr?: boolean };

/**
 * Analyse un DAO : texte, tableaux de quantités (DQE) et métadonnées principales.
 * 1. Toujours le mode natif d'abord (environ 2 secondes).
 * 2. Scan détecté (pas de texte) : OCR hybride si autorisé et si le serveur OCR répond, sinon erreur claire.
 */
export async function extraireDaoNatif(filePath: string, options: OptionsDao = { ocr: true }): Promise<ResultatAnalyseDao> {
  const sortie = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-dao-'));
  try {
    let { texte: texteComplet, json } = await convertir(filePath, sortie, false);
    let parOcr = false;

    if (estScan(texteComplet)) {
      if (!(await ocrDisponible())) throw new ErreurDao(MESSAGE_OCR_ABSENT, 503, 'OCR_INDISPONIBLE');
      // Le client peut demander d'abord le seul diagnostic, pour afficher « Scan détecté. OCR en cours… »
      if (!options.ocr) throw new ErreurDao('Scan détecté : OCR nécessaire.', 422, 'SCAN_DETECTE');
      fs.rmSync(sortie, { recursive: true, force: true });
      fs.mkdirSync(sortie);
      ({ texte: texteComplet, json } = await convertir(filePath, sortie, true));
      parOcr = true;
      if (estScan(texteComplet)) {
        throw new ErreurDao("L'OCR n'a trouvé aucun texte lisible. Scannez de nouveau le DAO en meilleure qualité (300 DPI, page bien éclairée et à plat).", 422, 'OCR_ECHEC');
      }
    }

    // Partie 3.1 du manuel (conformité) · Un tableau mal formé est ignoré : jamais d'erreur 500 à cause d'un tableau
    const tableaux = trouverTableaux(json.kids ?? json)
      .map((t) => {
        let lignes: ReturnType<typeof lignesDuTableau> = null;
        try { lignes = lignesDuTableau(t); } catch { lignes = null; }
        return { page: typeof t['page number'] === 'number' ? (t['page number'] as number) : undefined, lignes };
      })
      .filter((t): t is { page: number | undefined; lignes: NonNullable<typeof t.lignes> } => !!t.lignes && t.lignes.length > 0);
    const metadonnees = extraireMetadonnees(texteComplet);

    // Ni métadonnée ni tableau de quantités : ce n'est vraisemblablement pas un DAO
    if (!Object.keys(metadonnees).length && !tableaux.length) {
      throw new ErreurDao("Ce PDF ne ressemble pas à un Dossier d'Appel d'Offres : aucun numéro de DAO, aucune date limite et aucun tableau de quantités n'ont été trouvés.", 422);
    }

    const avertissements: string[] = [];
    if (!metadonnees.numeroDao) avertissements.push('Numéro du DAO non trouvé : à saisir.');
    if (!metadonnees.autorite) avertissements.push('Autorité contractante non trouvée : à saisir.');
    if (!metadonnees.dateLimite) avertissements.push('Date limite de dépôt non trouvée : à saisir.');
    if (metadonnees.caution === undefined) avertissements.push('Montant de la caution non trouvé : à saisir.');
    // Texte issu de l'OCR : des caractères peuvent être mal reconnus
    if (parOcr) avertissements.push('Texte obtenu par OCR (document scanné) : relisez chaque champ et chaque quantité.');
    // Absence de tableau : pas un avertissement bloquant, la page affiche un message dédié (tableaux = [])
    return { texteComplet, tableaux, metadonnees, avertissements, ocr: parOcr };
  } finally {
    fs.rmSync(sortie, { recursive: true, force: true });
  }
}
