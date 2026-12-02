// Projet · « Créer un nouveau projet » : menu en cascade sur un seul panneau.
// Colonne 1 : procédure (au survol, ses natures s'ouvrent à droite) ; colonne 2 : nature du marché ;
// colonne 3 : récapitulatif et démarrage (import du DAO ou saisie). Les pièces du dossier se déplient en dessous.
// Le choix est transmis à l'import du DAO ou à la saisie manuelle (paramètres d'adresse).
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Briefcase, CheckCircle2, ChevronDown, ChevronRight, ClipboardList, FileSignature, FileUp, FolderPlus, Gavel, HardHat, Handshake, Info,
  Mail, MinusCircle, Package, PenLine, PlusCircle, Receipt, Users,
} from 'lucide-react';
import {
  AIDE_NATURE, AIDE_PROCEDURE, LIBELLES_NATURE, LIBELLES_PROCEDURE, LIBELLES_ORIGINE, NATURES_MARCHE, SCHEMA_OFFRES, TYPES_PROCEDURE, pieceSchemaExigee,
  type OriginePiece, type PieceSchema, type TypeProcedure,
} from '@domain/rules/procedure.rules';
import type { TypeMarche } from '@domain/rules/filtres-soumissions.rules';
import { PageBanner } from '@frontend/components/Layout/PageBanner';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const ICONES_PROCEDURE: Record<TypeProcedure, typeof Mail> = { ODS: Handshake, CR: Mail, AMI: Users, DPX: Receipt, AO: Gavel, AUTRE: PenLine };
const ICONES_NATURE: Record<TypeMarche, typeof Mail> = { TRAVAUX: HardHat, FOURNITURES: Package, SERVICES: Briefcase };
const COULEUR_ORIGINE: Record<OriginePiece, string> = {
  GENEREE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  SECOP: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  A_JOINDRE: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
};

/** « 13 générées », « 1 du dossier SECOP », « 4 à joindre » */
const compteur = (n: number, o: OriginePiece) => o === 'GENEREE' ? `${n} générée${n > 1 ? 's' : ''}` : o === 'SECOP' ? `${n} du dossier SECOP` : `${n} à joindre`;

/** Paramètres d'adresse transmis aux pages de création (lus par lireProjetAdresse). */
export function adresseProjet(chemin: string, p: { procedure: string; autre: string; nature: string }): string {
  const q = new URLSearchParams();
  if (p.procedure) q.set('procedure', p.procedure);
  if (p.procedure === 'AUTRE' && p.autre.trim()) q.set('autre', p.autre.trim());
  if (p.nature) q.set('nature', p.nature);
  const s = q.toString();
  return s ? `${chemin}?${s}` : chemin;
}

/** Colonne d'une offre : pièces exigées (avec provenance) et pièces non exigées pour ce projet. */
function ListeOffre({ titre, icone, pieces, procedure, nature, vide }: { titre: string; icone: ReactNode; pieces: PieceSchema[]; procedure: TypeProcedure | null; nature: TypeMarche; vide?: string }) {
  const exigees = pieces.filter((p) => pieceSchemaExigee(p, { procedure, nature }));
  return (
    <div className="overflow-hidden rounded-lg border border-tk-border">
      <h3 className="flex items-center justify-between gap-2 border-b border-tk-border bg-tk-panel px-4 py-2.5 text-sm font-semibold uppercase tracking-wide">
        <span className="flex items-center gap-2">{icone} {titre}</span>
        {!vide && <span className="rounded-full bg-tk-card px-2.5 py-0.5 text-xs normal-case">{exigees.length} pièce{exigees.length > 1 ? 's' : ''}</span>}
      </h3>
      {vide ? <p className="flex items-center gap-2 p-4 text-sm text-tk-muted"><Info className="h-4 w-4 shrink-0" /> {vide}</p> : (
        <ul className="divide-y divide-tk-border">
          {pieces.map((p) => {
            const exigee = pieceSchemaExigee(p, { procedure, nature });
            return (
              <li key={p.code} title={p.aide} className={`flex items-start gap-3 px-4 py-2.5 ${exigee ? '' : 'opacity-55'}`}>
                {exigee ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-tk-accent" /> : <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-tk-muted" />}
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${exigee ? '' : 'line-through'}`}>
                    {p.libelle}{exigee && p.condition && <span className="ml-1 text-xs font-normal text-tk-muted">({p.condition})</span>}
                  </p>
                  <p className="text-xs text-tk-muted">{exigee ? p.aide : 'Non exigée pour ce type de projet.'}</p>
                </div>
                {exigee && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${COULEUR_ORIGINE[p.origine]}`}>{LIBELLES_ORIGINE[p.origine]}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Élément d'une colonne du menu : actif (survol ou choix), choisi (coche), flèche s'il ouvre une sous-liste. */
function Element({ actif, choisi, onClick, onMouseEnter, icone, titre, sous, fleche }: {
  actif: boolean; choisi: boolean; onClick: () => void; onMouseEnter?: () => void; icone: ReactNode; titre: string; sous?: string; fleche?: boolean;
}) {
  return (
    <button type="button" role="menuitemradio" aria-checked={choisi} onClick={onClick} onMouseEnter={onMouseEnter} onFocus={onMouseEnter}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition ${actif ? 'bg-[color-mix(in_srgb,var(--tk-accent)_14%,transparent)]' : 'hover:bg-tk-panel'}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${choisi ? 'bg-tk-accent text-white' : 'bg-tk-panel text-tk-accent'}`}>{icone}</span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${choisi ? 'font-semibold text-tk-accent' : 'font-medium'}`}>{titre}</span>
        {sous && <span className="block truncate text-xs text-tk-muted">{sous}</span>}
      </span>
      {choisi && !fleche && <CheckCircle2 className="h-4 w-4 shrink-0 text-tk-accent" />}
      {fleche && <ChevronRight className={`h-4 w-4 shrink-0 ${actif ? 'text-tk-accent' : 'text-tk-muted'}`} />}
    </button>
  );
}

const titreColonne = 'px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-tk-muted';

export function NouveauProjetPage() {
  // Procédure choisie depuis le tableau de bord (?procedure=DPX)
  const [adresse] = useSearchParams();
  const [procedure, setProcedure] = useState<TypeProcedure | ''>(() => (TYPES_PROCEDURE as readonly string[]).includes(adresse.get('procedure') ?? '') ? adresse.get('procedure') as TypeProcedure : '');
  const [autre, setAutre] = useState('');
  const [nature, setNature] = useState<TypeMarche | ''>('');
  // Procédure survolée : ouvre sa liste de natures sans changer le choix
  const [survol, setSurvol] = useState<TypeProcedure | null>(null);
  const [voirPieces, setVoirPieces] = useState(false);
  const actif = survol ?? (procedure || null);
  const choix = { procedure, autre, nature };
  const procedureFaite = procedure !== '' && (procedure !== 'AUTRE' || autre.trim() !== '');
  const pret = procedureFaite && nature !== '';
  const natureApercu: TypeMarche = nature || 'TRAVAUX';
  const toutes = [...SCHEMA_OFFRES.technique, ...SCHEMA_OFFRES.financiere].filter((p) => pieceSchemaExigee(p, { procedure: procedure || null, nature: natureApercu }));
  const compte = (o: OriginePiece) => toutes.filter((p) => p.origine === o).length;
  const bloque = (e: { preventDefault: () => void }) => { if (!pret) e.preventDefault(); };
  const choisirNature = (n: TypeMarche) => { if (actif) setProcedure(actif); setNature(n); setSurvol(null); };
  const IconeProc = procedure ? ICONES_PROCEDURE[procedure] : FolderPlus;

  return (
    <div className="mx-auto w-full space-y-6">
      <PageBanner titre="Créer un nouveau projet" description="Choisissez la procédure, puis la nature du marché : l’application prépare la liste des pièces de votre dossier."
        icone={<FolderPlus className="h-5 w-5" />} />

      {/* Menu en cascade : procédure → nature → démarrage */}
      <div className="grid w-full grid-cols-1 overflow-hidden rounded-xl border border-tk-border bg-tk-card lg:grid-cols-[18rem_16rem_minmax(0,1fr)]" onMouseLeave={() => setSurvol(null)}>
        <nav role="menu" aria-label="Type de procédure" className="border-b border-tk-border p-3 lg:border-b-0 lg:border-r">
          <p className={titreColonne}>1 · Procédure</p>
          {TYPES_PROCEDURE.map((t) => {
            const Icone = ICONES_PROCEDURE[t];
            return <Element key={t} actif={actif === t} choisi={procedure === t} fleche icone={<Icone className="h-4 w-4" />}
              titre={t === 'AUTRE' ? AIDE_PROCEDURE.AUTRE.titre : t === 'ODS' ? 'ODS · Offre de services' : LIBELLES_PROCEDURE[t]} sous={AIDE_PROCEDURE[t].aide}
              onMouseEnter={() => setSurvol(t)} onClick={() => { setProcedure(t); setSurvol(null); }} />;
          })}
        </nav>

        <div role="menu" aria-label="Nature du marché" className="border-b border-tk-border p-3 lg:border-b-0 lg:border-r">
          <p className={titreColonne}>2 · Nature du marché</p>
          {!actif ? <p className="flex items-start gap-2 px-3 py-2 text-sm text-tk-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" /> Survolez ou choisissez une procédure.</p> : (
            <>
              {actif === 'AUTRE' && (
                <input aria-label="Nom de la procédure" maxLength={100} className={`${champ} mb-2`} placeholder="Nom : entente directe…" value={autre}
                  onChange={(e) => { setAutre(e.target.value); setProcedure('AUTRE'); }} />
              )}
              {NATURES_MARCHE.map((n) => {
                const Icone = ICONES_NATURE[n];
                return <Element key={n} actif={nature === n && procedure === actif} choisi={nature === n && procedure === actif} icone={<Icone className="h-4 w-4" />}
                  titre={LIBELLES_NATURE[n]} sous={AIDE_NATURE[n]} onClick={() => choisirNature(n)} />;
              })}
            </>
          )}
        </div>

        {/* Récapitulatif et démarrage */}
        <div className="flex flex-col gap-4 p-5">
          <p className={`${titreColonne} px-0`}>3 · Démarrer</p>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-tk-accent text-white"><IconeProc className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="font-semibold">{procedure ? (procedure === 'AUTRE' ? autre.trim() || 'Autre procédure (à nommer)' : AIDE_PROCEDURE[procedure].titre) : 'Aucune procédure choisie'}{nature ? ` · ${LIBELLES_NATURE[nature]}` : ''}</p>
              <p className="text-sm text-tk-muted">{pret ? 'Votre choix est repris dans le formulaire qui s’ouvre.' : 'Choisissez la procédure puis la nature du marché.'}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {(['GENEREE', 'SECOP', 'A_JOINDRE'] as const).map((o) => (
              <span key={o} className={`rounded-full px-2.5 py-1 ${COULEUR_ORIGINE[o]}`}>{compteur(compte(o), o)}</span>
            ))}
          </div>
          <div className="mt-auto grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Link to={adresseProjet('/marches/importer', choix)} aria-disabled={!pret} onClick={bloque} title="Le DAO en PDF ou Word : numéro, objet, lots et lignes du devis lus automatiquement."
              className={`inline-flex items-center justify-center gap-2 rounded-lg bg-tk-accent px-4 py-2.5 font-semibold text-white hover:bg-tk-accent-hover ${pret ? '' : 'pointer-events-none opacity-50'}`}>
              <FileUp className="h-4 w-4" /> Importer le DAO</Link>
            <Link to={adresseProjet('/marches/nouveau', choix)} aria-disabled={!pret} onClick={bloque} title="DAO non lisible automatiquement : vous le joignez et saisissez les informations."
              className={`inline-flex items-center justify-center gap-2 rounded-lg border border-tk-accent px-4 py-2.5 font-semibold text-tk-accent hover:bg-[color-mix(in_srgb,var(--tk-accent)_10%,transparent)] ${pret ? '' : 'pointer-events-none opacity-50'}`}>
              <PlusCircle className="h-4 w-4" /> Saisir à la main</Link>
          </div>
        </div>
      </div>

      {/* Pièces du dossier : repliées par défaut pour ne pas encombrer */}
      <div className="w-full rounded-xl border border-tk-border bg-tk-card">
        <button type="button" aria-expanded={voirPieces} onClick={() => setVoirPieces((v) => !v)} className="flex w-full items-center gap-2 p-4 text-left">
          <ClipboardList className="h-5 w-5 text-tk-accent" />
          <span className="flex-1"><span className="block font-semibold">Pièces que votre dossier devra contenir</span>
            <span className="block text-sm text-tk-muted">{toutes.length} pièces pour {pret ? 'vos choix' : 'l’aperçu'} · survolez une pièce pour savoir d’où elle vient.</span></span>
          <ChevronDown className={`h-5 w-5 text-tk-muted transition ${voirPieces ? 'rotate-180' : ''}`} />
        </button>
        <div className={`grid grid-cols-1 gap-4 px-4 pb-4 xl:grid-cols-2 ${voirPieces ? '' : 'hidden'}`}>
          <ListeOffre titre="Offre technique" icone={<FileSignature className="h-4 w-4" />} pieces={SCHEMA_OFFRES.technique} procedure={procedure || null} nature={natureApercu} />
          <ListeOffre titre="Offre financière" icone={<Receipt className="h-4 w-4" />} pieces={SCHEMA_OFFRES.financiere} procedure={procedure || null} nature={natureApercu}
            vide={procedure === 'AMI' ? 'Pas d’offre financière pour une manifestation d’intérêt (AMI) : seules vos références et capacités sont évaluées.' : undefined} />
        </div>
      </div>
    </div>
  );
}
