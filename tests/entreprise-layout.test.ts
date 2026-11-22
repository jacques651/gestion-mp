// Partie 5 du manuel : vérifier les grilles et la largeur des champs de la fiche entreprise.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { EntreprisePage } from '@frontend/features/parametres/EntreprisePage';

// Inspecter aussi le formulaire masqué pendant le chargement sans modifier les états React.
const source = ts.createSourceFile('EntreprisePage.tsx', readFileSync(
  new URL('../frontend/src/features/parametres/EntreprisePage.tsx', import.meta.url), 'utf8',
), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const elements: ts.JsxElement[] = [];
const appels: ts.CallExpression[] = [];
function parcourir(noeud: ts.Node): void {
  if (ts.isJsxElement(noeud)) elements.push(noeud);
  if (ts.isCallExpression(noeud) && noeud.expression.getText(source) === 'ligne') appels.push(noeud);
  ts.forEachChild(noeud, parcourir);
}
parcourir(source);

function classe(element: ts.JsxElement): string {
  const attribut = element.openingElement.attributes.properties.find(
    (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText(source) === 'className',
  );
  return attribut?.initializer && ts.isStringLiteral(attribut.initializer) ? attribut.initializer.text : '';
}

describe('Présentation de la fiche entreprise', () => {
  it('centre la page et conserve l’espacement des sections pendant le chargement', () => {
    const html = renderToStaticMarkup(createElement(EntreprisePage));
    expect(html).toContain('<div class="mx-auto w-full max-w-6xl space-y-6">');
  });

  it('utilise deux cartes pleine largeur avec une grille adaptée aux petits écrans', () => {
    const grilles = elements.filter((e) => e.openingElement.tagName.getText(source) === 'fieldset');
    expect(grilles).toHaveLength(2);
    for (const grille of grilles) {
      expect(classe(grille).split(/\s+/)).toEqual(expect.arrayContaining([
        'grid', 'w-full', 'grid-cols-1', 'md:grid-cols-2', 'gap-6',
      ]));
    }
    expect(source.text).not.toContain('sm:col-span-2');
  });

  it('réserve deux colonnes aux champs longs et une colonne aux identifiants et au téléphone', () => {
    const larges = appels.filter((appel) => appel.arguments[3]?.kind === ts.SyntaxKind.TrueKeyword);
    expect(larges.map((appel) => (appel.arguments[0] as ts.StringLiteral).text)).toEqual([
      'raisonSociale', 'adresse', 'banqueCaution',
    ]);
    const telephoneEtRccm = appels.filter((appel) => ['telephone', 'rccm'].includes(
      (appel.arguments[0] as ts.StringLiteral).text,
    ));
    expect(telephoneEtRccm).toHaveLength(2);
    expect(telephoneEtRccm.every((appel) => appel.arguments.length < 4)).toBe(true);
    const ifu = elements.find((e) => e.openingElement.tagName.getText(source) === 'label'
      && e.children.some((enfant) => ts.isJsxText(enfant) && enfant.text.trim() === 'IFU'));
    expect(ifu).toBeDefined();
    expect(classe(ifu!)).toBe('text-sm text-tk-muted');
    expect(source.text).toContain("large ? 'md:col-span-2' : ''");
    expect(source.text).toContain('text-xs text-tk-muted md:col-span-2');
    expect(source.text).toContain('flex items-center gap-2 text-sm text-tk-muted md:col-span-2');
  });
});
