// Partie 19.3 : contrôler les cartes et formulaires, même avant le chargement du marché.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { MarcheDetailPage } from '@frontend/features/offres/MarcheDetailPage';

const source = ts.createSourceFile('MarcheDetailPage.tsx', readFileSync(
  new URL('../frontend/src/features/offres/MarcheDetailPage.tsx', import.meta.url), 'utf8',
), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const elements: ts.JsxElement[] = [];
function parcourir(noeud: ts.Node): void {
  if (ts.isJsxElement(noeud)) elements.push(noeud);
  ts.forEachChild(noeud, parcourir);
}
parcourir(source);
function classes(element: ts.JsxElement): string[] {
  const attribut = element.openingElement.attributes.properties.find(
    (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText(source) === 'className',
  );
  return attribut?.initializer && ts.isStringLiteral(attribut.initializer)
    ? attribut.initializer.text.split(/\s+/) : [];
}
const balises = (nom: string) => elements.filter((e) => e.openingElement.tagName.getText(source) === nom);

describe('Présentation du détail de marché', () => {
  it('centre le contenu et conserve le même cadre pendant le chargement', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(MarcheDetailPage)));
    expect(html).toContain('<div class="mx-auto w-full max-w-6xl space-y-6">');
    expect(balises('div').filter((e) => classes(e).includes('max-w-6xl'))).toHaveLength(3);
    expect(source.text).not.toContain('\u2014');
  });

  it('étend les cartes de groupement et de lettre sur toute la largeur', () => {
    const cartes = balises('section');
    expect(cartes).toHaveLength(2);
    for (const carte of cartes) expect(classes(carte)).toContain('w-full');
    const lettre = cartes.find((e) => e.getText(source).includes('Lettre de soumission et dossier complet'))!;
    expect(classes(lettre)).toEqual(expect.arrayContaining(['grid', 'grid-cols-1', 'md:grid-cols-2', 'gap-6']));
  });

  it('place les téléchargements en fin de carte et conserve le tableau pleine largeur', () => {
    for (const action of ['onClick={telechargerLettre}', 'onClick={telechargerZip}', 'onClick={() => telechargerAccord']) {
      const groupe = balises('div').find((e) => classes(e).includes('justify-end') && e.getText(source).includes(action));
      expect(groupe).toBeDefined();
    }
    const tableau = balises('table')[0];
    expect(classes(tableau)).toContain('w-full');
    expect(classes(tableau.parent as ts.JsxElement)).toEqual(expect.arrayContaining(['w-full', 'overflow-x-auto']));
  });

  it('utilise deux colonnes pour les champs courts et toute la largeur pour l’article', () => {
    expect(classes(balises('form')[0])).toEqual(expect.arrayContaining(['grid', 'w-full', 'grid-cols-1', 'md:grid-cols-2', 'gap-6']));
    const article = balises('label').find((e) => e.getText(source).includes('>Article ('))!;
    expect(classes(article)).toContain('md:col-span-2');
    for (const champ of ['>Quantité', '>Prix unitaire HT', '>Validité (jours)', '>Fait à']) {
      const label = balises('label').find((e) => e.getText(source).includes(champ))!;
      expect(classes(label)).not.toContain('md:col-span-2');
    }
    expect(source.text).not.toContain('col-span-3');
  });
});
