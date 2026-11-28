// Partie 21.2 · GestionMP.exe lancé par double-clic : fenêtre gardée ouverte, navigateur, messages clairs
import { spawn } from 'node:child_process';

/**
 * Vrai si l'exécutable a été lancé par double-clic depuis l'Explorateur (et non depuis une invite de commandes).
 * Windows ouvre alors une console dédiée : stdout peut être un TTY, mais la variable PROMPT, posée par cmd.exe
 * pour ses programmes, est absente. Sans terminal (isTTY faux), on considère aussi le mode double-clic.
 */
export function estDoubleClic(env: NodeJS.ProcessEnv = process.env, isTTY = process.stdout.isTTY, dansExecutable = true): boolean {
  if (!dansExecutable || env.GMP_MODE_CONSOLE === '1') return false;
  return !isTTY || !env.PROMPT;
}

/**
 * Commande d'ouverture du navigateur par défaut, sans passer par le shell (chemins avec espaces, absence de cmd) :
 * Windows : rundll32 url.dll,FileProtocolHandler ; macOS : open ; Linux : xdg-open.
 */
export function commandeNavigateur(url: string, plateforme: NodeJS.Platform = process.platform): { commande: string; args: string[] } {
  if (plateforme === 'win32') return { commande: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', url] };
  if (plateforme === 'darwin') return { commande: 'open', args: [url] };
  return { commande: 'xdg-open', args: [url] };
}

/** Ouvre le navigateur sans bloquer ni faire planter le serveur ; repli « cmd /c start » sous Windows. */
export function ouvrirNavigateur(url: string, journal: (m: string) => void = console.log): void {
  const lancer = (commande: string, args: string[], repli?: () => void) => {
    try {
      const p = spawn(commande, args, { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: commande === 'cmd.exe' });
      p.on('error', () => (repli ? repli() : journal(`Ouvrez votre navigateur à l'adresse ${url}`)));
      p.unref();
    } catch { if (repli) repli(); else journal(`Ouvrez votre navigateur à l'adresse ${url}`); }
  };
  const { commande, args } = commandeNavigateur(url);
  lancer(commande, args, process.platform === 'win32' ? () => lancer('cmd.exe', ['/d', '/c', `start "" "${url}"`]) : undefined);
}

/** Bandeau affiché dans la fenêtre noire du mode double-clic. */
export function bandeauDemarrage(url: string): string {
  const ligne = '='.repeat(64);
  return [ligne, '  GESTION_MP est démarré. Le navigateur va s\'ouvrir.', `  Adresse : ${url}`, '',
    '  Ne fermez pas cette fenêtre : la fermer arrête GESTION_MP.', ligne].join('\n');
}

/**
 * Mode double-clic : garde le processus et la fenêtre ouverts. En cas d'erreur fatale, le message reste
 * affiché jusqu'à ce que l'utilisateur appuie sur Entrée (sinon la fenêtre se fermait sans rien montrer).
 */
export function garderFenetreOuverte(): void {
  process.stdin.resume();
}

export function attendreAvantFermeture(message: string, code = 1): void {
  console.error(`\n${message}\n\nAppuyez sur Entrée pour fermer cette fenêtre.`);
  process.stdin.resume();
  process.stdin.once('data', () => process.exit(code));
}
