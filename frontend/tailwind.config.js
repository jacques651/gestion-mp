// Partie 20.2 · Tailwind : couleurs du thème Vert-ardoise reliées aux variables CSS
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // Partie 20.5 : aligner la variante sombre sur le sélecteur des variables CSS.
  darkMode: ['variant', ':root[data-theme="dark"] &'],
  theme: {
    extend: {
      colors: {
        tk: {
          app: 'var(--tk-bg-app)',
          sidebar: 'var(--tk-bg-sidebar)',
          panel: 'var(--tk-bg-panel)',
          card: 'var(--tk-bg-card)',
          border: 'var(--tk-border)',
          accent: 'var(--tk-accent)',
          'accent-hover': 'var(--tk-accent-hover)',
          text: 'var(--tk-text-main)',
          muted: 'var(--tk-text-muted)',
        },
      },
      backgroundImage: {
        'tk-dark': 'var(--tk-grad-dark)',
        'tk-sidebar': 'var(--tk-grad-sidebar)',
        'tk-halo': 'var(--tk-halo)',
      },
      fontFamily: { sans: ['Inter', 'sans-serif'] },
    },
  },
  plugins: [],
};
