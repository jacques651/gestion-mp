// Partie 24.2 — Cadre des pages de connexion et d'inscription : carte deux colonnes
import type { ReactNode } from 'react';
import { BadgeCheck, FileSignature, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '@frontend/components/Layout/ThemeToggle';
import { CarteDeuxColonnes, Ecusson, ListePuces, NomApplication, TitreMarque } from '@frontend/components/Brand/Marque';

// Présentation de l'application (colonne gauche)
const ATOUTS = [
  { texte: 'Contrôle des prix par rapport à la mercuriale', icone: <BadgeCheck className="h-3.5 w-3.5" /> },
  { texte: 'Suivi des pièces SECOP et du dossier à la date limite', icone: <ShieldCheck className="h-3.5 w-3.5" /> },
  { texte: 'Lettre de soumission PDF en chiffres et en lettres', icone: <FileSignature className="h-3.5 w-3.5" /> },
];

export function AuthCard({ titre, sousTitre, children }: { titre: string; sousTitre: string; children: ReactNode }) {
  return (
    <CarteDeuxColonnes
      entete={<ThemeToggle />}
      gauche={<><Ecusson /><NomApplication /><ListePuces elements={ATOUTS} /></>}
      droite={
        <>
          <TitreMarque />
          <h2 className="mt-8 text-xl font-bold text-tk-text">{titre}</h2>
          <p className="mt-1 text-center text-sm text-tk-muted">{sousTitre}</p>
          <div className="mt-7 w-full max-w-[370px]">{children}</div>
          <p className="mt-6 text-xs text-tk-muted">GESTION_MP v{__APP_VERSION__}</p>
        </>
      }
    />
  );
}

/** Bouton principal des écrans d'authentification. */
export const boutonAuth = 'flex w-full items-center justify-center gap-2 rounded-xl bg-[#115e56] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0f766e] disabled:cursor-not-allowed disabled:opacity-70';
