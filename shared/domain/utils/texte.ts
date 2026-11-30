// Partie 3.1 du manuel : transformer le texte extrait du DAO en texte simple, sans dépendance au navigateur.
const ENTITES: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'",
};

/** Nettoie les champs importés sans supprimer les séparations de lignes des PDF natifs. */
export function nettoyerTexte(texte: string): string {
  return texte
    // Partie 3.1 : décoder aussi les balises doublement encodées par certains exports PDF.
    .replace(/&(?:(?:amp|#0*38|#x0*26);)*(#x[0-9a-f]+|#\d+|amp|lt|gt|nbsp|quot|apos);/gi, (entite: string, code: string) => {
      if (!code.startsWith('#')) return ENTITES[code.toLowerCase()] ?? entite;
      const valeur = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return valeur > 0 && valeur <= 0x10ffff && !(valeur >= 0xd800 && valeur <= 0xdfff)
        ? String.fromCodePoint(valeur) : entite;
    })
    .replace(/<!--[^]*?-->/g, ' ')
    // Les retours HTML internes à un champ deviennent des espaces pour ne pas tronquer l'autorité.
    .replace(/<\s*\/?\s*br\s*\/?\s*>/gi, ' ')
    .replace(/<\/?(?:p|div|li|tr|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<\/?[a-z][a-z0-9:-]*(?:\s+[^<>]*?)?\s*\/?>/gi, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Partie 3.1 · Texte nettoyé sur une seule ligne (affichage en tableau, titre, liste déroulante). */
export function uneLigne(texte: string | null | undefined): string {
  return nettoyerTexte(texte ?? '').replace(/\s*\n\s*/g, ' ');
}

/** Coupe à « max » caractères sur une fin de mot, avec « … ». */
export function court(texte: string, max: number): string {
  if (texte.length <= max) return texte;
  const c = texte.slice(0, max);
  const i = c.lastIndexOf(' ');
  return `${(i > max * 0.6 ? c.slice(0, i) : c).trim()}…`;
}

/**
 * Date limite facultative · Date de référence (AAAA-MM-JJ) pour la validité des pièces :
 * la date limite de dépôt si elle est connue, sinon la date du jour.
 */
export function dateReference(dateLimiteDepot: string | null | undefined, aujourdhui = new Date()): string {
  return (dateLimiteDepot ?? aujourdhui.toISOString()).slice(0, 10);
}
