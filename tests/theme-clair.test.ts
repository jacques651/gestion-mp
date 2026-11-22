// Partie 20.5 : vérifier les couleurs réellement consommées et le raccordement des ombres aux cartes.
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../frontend/src/index.css', import.meta.url), 'utf8');
const css = postcss.parse(source);
function variables(selecteur: string): Record<string, string> {
  const valeurs: Record<string, string> = {};
  css.walkRules(selecteur, (regle) => { regle.walkDecls((d) => { valeurs[d.prop] = d.value; }); });
  return valeurs;
}

describe('Contraste du thème clair', () => {
  it('sépare le fond grisé des cartes blanches avec les variables utilisées par Tailwind', () => {
    expect(variables(':root:not([data-theme="dark"])')).toMatchObject({
      '--tk-bg-app': '#f2f6f5', '--tk-bg-card': '#ffffff', '--tk-surface': '#ffffff',
      '--tk-border': '#e3ebe8', '--tk-text-main': '#0f172a', '--tk-ink': '#0f172a',
      '--tk-text-muted': '#64748b', '--tk-muted': '#64748b',
      '--tk-grad-dark': 'linear-gradient(#f2f6f5, #f2f6f5)',
    });
  });

  it('applique une ombre légère aux cartes, uniquement en mode clair', () => {
    expect(variables(':root:not([data-theme="dark"])')['--tk-shadow-card']).toBe(
      '0 4px 12px -2px rgba(15,23,42,.08), 0 2px 4px -2px rgba(15,23,42,.05)',
    );
    const cartes = ':where(:root:not([data-theme="dark"])) :where(.bg-tk-card.rounded-xl, .bg-tk-card.rounded-lg)';
    expect(variables(cartes)['box-shadow']).toBe('var(--tk-shadow-card)');
  });

  it('conserve les couleurs sombres et les deux tons sarcelle du dégradé principal', () => {
    expect(variables(':root')).toMatchObject({
      '--tk-bg-app': '#060b0a', '--tk-bg-card': '#0d1816', '--tk-accent': '#14b8a6',
      '--tk-shadow-card': 'none',
      '--tk-grad-primary': 'linear-gradient(135deg, var(--tk-accent), var(--tk-accent-hover))',
    });
    expect(variables(':where(:root:not([data-theme="dark"])) :where(button, a, span).bg-tk-accent')['background-image']).toBe('var(--tk-grad-primary)');
  });

  it('active les utilitaires sombres seulement lorsque le mode sombre est explicitement choisi', () => {
    const tailwind = readFileSync(new URL('../frontend/tailwind.config.js', import.meta.url), 'utf8');
    expect(tailwind).toContain("darkMode: ['variant', ':root[data-theme=\"dark\"] &']");
  });
});
