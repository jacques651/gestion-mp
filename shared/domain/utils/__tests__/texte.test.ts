// Partie 3.1 du manuel : nettoyage commun au serveur et aux champs d'import.
import { describe, expect, it } from 'vitest';
import { nettoyerTexte } from '@domain/utils/texte';

describe('nettoyerTexte', () => {
  it.each([
    '&amp;lt;br&amp;gt;', '&amp;amp;lt;BR /&amp;amp;gt;',
    '&#38;lt;br&#38;gt;', '&#x26;lt;/br&#x26;gt;',
    '&amp;#60;br&amp;#62;', '&amp;lt;/br&amp;gt;',
  ])('retire une balise encodée plusieurs fois : %s', (balise) => {
    const propre = nettoyerTexte(`Ministère${balise}de la Santé`);
    expect(propre).toBe('Ministère de la Santé');
    expect(nettoyerTexte(propre)).toBe(propre);
  });
  it.each(['<br>', '<br/>', '<br />', '</br>', '<BR>', '</BR>'])('remplace %s par un espace', (balise) => {
    expect(nettoyerTexte(`Ministère${balise}de la Santé`)).toBe('Ministère de la Santé');
  });
  it('supprime les balises en gardant les mots et les séparations des paragraphes', () => {
    expect(nettoyerTexte(' <p>Service <b>public</b></p><div>Direction</div> ')).toBe('Service public\nDirection');
  });
  it('décode les entités courantes et numériques et nettoie les balises encodées', () => {
    expect(nettoyerTexte('&lt;b&gt;A&amp;B&lt;/b&gt;&nbsp;&quot;C&quot; &apos;D&apos; &#233; &#xE8;')).toBe('A&B "C" \'D\' é è');
  });
  it('préserve les comparaisons et les nouvelles lignes des PDF natifs', () => {
    const natif = 'Objet : débit < 10 et > 2\nDate limite : 15 décembre 2026';
    expect(nettoyerTexte(natif)).toBe(natif);
  });
  it('réduit les espaces et retire les lignes vides périphériques', () => {
    expect(nettoyerTexte('\r\n  Autorité   contractante  \r\n\r\n  Ministère\t Santé \n')).toBe('Autorité contractante\nMinistère Santé');
    expect(nettoyerTexte('')).toBe('');
  });
  it('laisse les entités numériques invalides intactes sans exception', () => {
    expect(nettoyerTexte('&#0; &#xD800; &#1114112;')).toBe('&#0; &#xD800; &#1114112;');
  });
});
