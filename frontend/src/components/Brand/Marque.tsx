// Partie 24.1 — Éléments de marque partagés (écrans licence, connexion, inscription)
import type { ReactNode } from 'react';
import { Landmark } from 'lucide-react';

/** Écusson : bouclier clair à liseré turquoise, icône « bâtiment public » au centre. */
export function Ecusson({ taille = 150 }: { taille?: number }) {
  return (
    <div className="relative" style={{ width: taille, height: taille * 1.13 }}>
      <svg viewBox="0 0 150 170" className="absolute inset-0 h-full w-full drop-shadow-[0_10px_30px_rgba(20,184,166,0.25)]" aria-hidden>
        <path d="M6 6 H144 V92 C144 134 112 162 75 166 C38 162 6 134 6 92 Z" fill="#f4fbfa" stroke="var(--tk-accent)" strokeWidth="6" strokeLinejoin="round" />
      </svg>
      <Landmark className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 text-[#0f766e]"
        style={{ width: taille * 0.37, height: taille * 0.37 }} strokeWidth={1.6} />
    </div>
  );
}

/** En-tête de la colonne formulaire : icône + nom + trait d'accent. */
export function TitreMarque() {
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-3">
        <Landmark className="h-7 w-7 text-tk-accent" strokeWidth={1.8} />
        <span className="text-[26px] font-bold tracking-[0.14em] text-tk-text">GESTION_MP</span>
      </div>
      <div className="mt-3 h-1 w-14 rounded-full bg-tk-accent" />
    </div>
  );
}

/** Champ encadré avec libellé posé sur la bordure (style de la maquette). */
export function CadreChamp({ libelle, icone, actif, children }: { libelle: string; icone?: ReactNode; actif?: boolean; children: ReactNode }) {
  return (
    <div className={`relative rounded-xl border bg-tk-panel transition-colors focus-within:border-tk-accent ${actif ? 'border-tk-accent' : 'border-tk-border'}`}>
      <span className="pointer-events-none absolute -top-2 left-9 bg-tk-card px-1 text-[11px] font-semibold leading-none text-tk-accent">{libelle}</span>
      <div className="flex items-start gap-2.5 px-3.5 py-3">
        {icone && <span className="mt-0.5 shrink-0 text-tk-muted">{icone}</span>}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

/** Classe des champs placés dans un CadreChamp. */
export const saisieCadre = 'w-full bg-transparent text-sm text-tk-text outline-none placeholder:text-tk-muted/60';

/** Carte centrale deux colonnes : présentation (gauche) / contenu (droite). */
export function CarteDeuxColonnes({ gauche, droite, entete }: { gauche: ReactNode; droite: ReactNode; entete?: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-tk-dark p-4 sm:p-8">
      {entete && <div className="absolute right-4 top-4">{entete}</div>}
      <div className="grid w-full max-w-[1080px] overflow-hidden rounded-[22px] border border-tk-border shadow-[0_30px_80px_rgba(0,0,0,0.55)] md:grid-cols-2">
        <section className="hidden flex-col items-center justify-center gap-6 bg-[linear-gradient(135deg,#0b1513_0%,#0d1d1a_55%,#163634_100%)] px-8 py-12 sm:px-14 md:flex">
          {gauche}
        </section>
        <section className="flex flex-col items-center justify-center bg-tk-card px-6 py-10 sm:px-14 sm:py-12">
          {droite}
        </section>
      </div>
    </div>
  );
}

/** Liste d'étapes / d'atouts de la colonne gauche (élément actif surligné). */
export function ListePuces({ elements, actif = 0 }: { elements: { texte: string; icone?: ReactNode }[]; actif?: number }) {
  return (
    <ol className="w-full max-w-[360px] space-y-2">
      {elements.map(({ texte, icone }, i) => {
        const courant = i === actif;
        return (
          <li key={i} className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[13.5px] leading-snug transition-colors ${
            courant ? 'border-[#2b5a52] bg-[#1b3a35]/80 text-white' : 'border-transparent text-[#a7f3d0]/90'}`}>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              courant ? 'bg-[#5eead4] text-[#0b1513]' : 'border border-[#5eead4]/70 text-[#a7f3d0]'}`}>{icone ?? i + 1}</span>
            {texte}
          </li>
        );
      })}
    </ol>
  );
}

/** Bloc nom + sous-titre de la colonne gauche. */
export function NomApplication() {
  return (
    <div className="text-center">
      <h1 className="text-[26px] font-bold tracking-[0.18em] text-white">GESTION_MP</h1>
      <p className="mt-2 text-[11px] font-semibold tracking-[0.22em] text-[#5eead4]">GESTION DES MARCHÉS PUBLICS</p>
    </div>
  );
}
