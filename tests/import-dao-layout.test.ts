// Partie 3.1 du manuel : contrôler la présentation, y compris le formulaire conditionnel après analyse.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ImportDaoPage } from '@frontend/features/offres/ImportDaoPage';

// Lire la structure JSX permet de couvrir les sections masquées avant l'import sans simuler les états React.
const source = ts.createSourceFile('ImportDaoPage.tsx', readFileSync(
  new URL('../frontend/src/features/offres/ImportDaoPage.tsx', import.meta.url), 'utf8',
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

describe('Présentation de l’import DAO', () => {
  it('centre la page et conserve l’espacement entre les sections', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ImportDaoPage)));
    expect(html).toContain('<div class="mx-auto w-full max-w-6xl space-y-6">');
  });

  it('affiche les métadonnées sur une colonne puis deux, avec trois champs longs pleine largeur', () => {
    const grille = elements.find((e) => e.openingElement.tagName.getText(source) === 'fieldset');
    expect(grille).toBeDefined();
    expect(classes(grille!)).toEqual(expect.arrayContaining(['grid', 'w-full', 'grid-cols-1', 'md:grid-cols-2', 'gap-6']));
    const etiquettes = elements.filter((e) => e.openingElement.tagName.getText(source) === 'label');
    expect(etiquettes).toHaveLength(8);
    const titresLarges = etiquettes.filter((e) => classes(e).includes('md:col-span-2'))
      .map((e) => e.children.filter(ts.isJsxText).map((texte) => texte.text.trim()).join(''));
    expect(titresLarges).toEqual([
      'Titre (objet du marché)', 'Autorité contractante', 'Personne Responsable des Marchés (facultatif)',
    ]);
    expect(etiquettes.some((e) => classes(e).includes('sm:col-span-2'))).toBe(false);
  });

  it('conserve un tableau pleine largeur dans une carte avec défilement horizontal', () => {
    const tableau = elements.find((e) => e.openingElement.tagName.getText(source) === 'table');
    expect(tableau).toBeDefined();
    expect(classes(tableau!)).toContain('w-full');
    expect(ts.isJsxElement(tableau!.parent)).toBe(true);
    expect(classes(tableau!.parent as ts.JsxElement)).toEqual(expect.arrayContaining(['w-full', 'overflow-x-auto']));
  });
});
