// Partie 20.5 · Menu latéral organisé selon les 4 phases du montage d'un dossier de soumission
// Écran large (900 px et plus) : colonne fixe à gauche. Écran étroit : bandeau horizontal et menu déroulant.
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Archive, BadgeCheck, Building2, Calculator, CheckSquare, ChevronDown, Database, FileImage, FileText, FileUp,
  LayoutDashboard, Mail, Menu, PlusCircle, Scale, ShieldCheck, UserCheck, X, type LucideIcon,
} from 'lucide-react';

export interface LienMenu { vers: string; libelle: string; Icone: LucideIcon }
export interface SectionMenu { titre: string; liens: LienMenu[] }

export const SECTIONS: SectionMenu[] = [
  {
    titre: 'Phase 1 : Préparation',
    liens: [
      { vers: '/donnees-requises', libelle: 'Données requises', Icone: CheckSquare },
      { vers: '/parametres/entreprise', libelle: 'Fiche de l’entreprise', Icone: Building2 },
      // Libellé de la priorité 1 conservé (« Pièces SECOP » renommé « Dossier Administratif (SECOP) »)
      { vers: '/secop', libelle: 'Dossier Administratif (SECOP)', Icone: ShieldCheck },
      { vers: '/experts', libelle: 'Experts (CV)', Icone: UserCheck },
    ],
  },
  {
    titre: 'Phase 2 : Analyse',
    liens: [
      { vers: '/marches/importer', libelle: 'Importer un DAO', Icone: FileUp },
      { vers: '/mercuriale', libelle: 'Mercuriale', Icone: Database },
      { vers: '/comparateur-prix', libelle: 'Comparateur de prix', Icone: Scale },
      { vers: '/offres', libelle: 'Contrôle Mercuriale', Icone: BadgeCheck },
    ],
  },
  {
    titre: 'Phase 3 : Montage',
    liens: [
      // Projet · « Créer un nouveau projet » (type de procédure, puis les deux offres)
      { vers: '/projets/nouveau', libelle: 'Nouveau projet', Icone: PlusCircle },
      { vers: '/marches', libelle: 'Soumissions', Icone: FileText },
      { vers: '/simulateur-debourse', libelle: 'Simulateur déboursé', Icone: Calculator },
      { vers: '/lettres', libelle: 'Lettres', Icone: Mail },
    ],
  },
  {
    titre: 'Phase 4 : Finalisation',
    liens: [
      { vers: '/page-de-garde', libelle: 'Page de garde', Icone: FileImage },
      { vers: '/dossiers', libelle: 'Dossiers', Icone: Archive },
      { vers: '/dashboard', libelle: 'Tableau de bord', Icone: LayoutDashboard },
    ],
  },
];

/** Lien du menu : onglet actif surligné en sarcelle (couleur d'accent du thème). */
function Lien({ vers, libelle, Icone, onClick }: LienMenu & { onClick?: () => void }) {
  return (
    <NavLink to={vers} end onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
          isActive ? 'bg-[color-mix(in_srgb,var(--tk-accent)_15%,transparent)] font-semibold text-tk-accent' : 'text-tk-muted hover:bg-tk-card hover:text-tk-text'
        }`}>
      <Icone className="h-4 w-4 shrink-0" /> {libelle}
    </NavLink>
  );
}

/** Les 4 sections : titre (petites majuscules grisées), puis les liens ; espacement entre sections. */
function Sections({ onNaviguer }: { onNaviguer?: () => void }) {
  return (
    <>
      {SECTIONS.map((s) => (
        <nav key={s.titre} aria-label={s.titre} className="my-4 flex flex-col gap-1 first:mt-0">
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-tk-muted">{s.titre}</p>
          {s.liens.map((l) => <Lien key={l.vers} {...l} onClick={onNaviguer} />)}
        </nav>
      ))}
    </>
  );
}

export function Sidebar() {
  const [ouvert, setOuvert] = useState(false);
  const { pathname } = useLocation();
  const actif = SECTIONS.flatMap((s) => s.liens).find((l) => l.vers === pathname);

  return (
    <>
      {/* Écran large : colonne fixe, défilement propre si l’écran est bas */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-tk-border bg-tk-sidebar p-3 min-[900px]:flex menu-lateral">
        <p className="px-3 py-4 text-lg font-semibold">GESTION_MP</p>
        <Sections />
      </aside>

      {/* Écran étroit (moins de 900 px) : bandeau horizontal et menu déroulant */}
      <div className="relative z-30 border-b border-tk-border bg-tk-sidebar min-[900px]:hidden menu-lateral">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <p className="font-semibold">GESTION_MP</p>
          <button type="button" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} aria-controls="menu-mobile"
            className="inline-flex min-w-0 items-center gap-2 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-card">
            {ouvert ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span className="truncate">{actif?.libelle ?? 'Menu'}</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${ouvert ? 'rotate-180' : ''}`} />
          </button>
        </div>
        {ouvert && (
          <div id="menu-mobile" className="absolute inset-x-0 top-full max-h-[75vh] overflow-y-auto border-b border-tk-border bg-tk-sidebar px-3 pb-3 shadow-lg">
            <Sections onNaviguer={() => setOuvert(false)} />
          </div>
        )}
      </div>
    </>
  );
}
