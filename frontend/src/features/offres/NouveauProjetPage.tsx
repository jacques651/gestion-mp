// Projet · « Créer un nouveau projet » en trois étapes, avec des cartes explicatives :
// 1. type de procédure (ODS, CR, AMI, DPX, AO, autre), 2. nature du marché, 3. démarrage (import du DAO ou saisie).
// En dessous, les pièces que le dossier devra contenir (offre technique, offre financière), avec leur provenance.
// Le choix est transmis à l'import du DAO ou à la saisie manuelle (paramètres d'adresse).
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Briefcase, CheckCircle2, ClipboardList, FileSignature, FileUp, FolderPlus, Gavel, HardHat, Handshake, Info,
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

/** Carte de choix : icône, sigle, titre et phrase d'explication ; surlignée quand elle est choisie. */
function CarteChoix({ choisie, onClick, icone, sigle, titre, aide }: { choisie: boolean; onClick: () => void; icone: ReactNode; sigle?: string; titre: string; aide: string }) {
  return (
    <button type="button" role="radio" aria-checked={choisie} onClick={onClick}
      className={`relative flex h-full flex-col gap-2 rounded-xl border-2 p-4 text-left transition ${choisie
        ? 'border-tk-accent bg-[color-mix(in_srgb,var(--tk-accent)_12%,transparent)]'
        : 'border-tk-border bg-tk-card hover:border-[color-mix(in_srgb,var(--tk-accent)_50%,transparent)]'}`}>
      {choisie && <CheckCircle2 className="absolute right-3 top-3 h-5 w-5 text-tk-accent" />}
      <span className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${choisie ? 'bg-tk-accent text-white' : 'bg-tk-panel text-tk-accent'}`}>{icone}</span>
        <span>
          {sigle && <span className="block text-lg font-bold leading-tight">{sigle}</span>}
          <span className={`block font-semibold ${sigle ? 'text-sm' : ''}`}>{titre}</span>
        </span>
      </span>
      <span className="text-sm text-tk-muted">{aide}</span>
    </button>
  );
}

/** En-tête d'étape numérotée. */
function Etape({ numero, titre, aide, faite }: { numero: number; titre: string; aide: string; faite: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${faite ? 'bg-tk-accent text-white' : 'border-2 border-tk-accent text-tk-accent'}`}>
        {faite ? <CheckCircle2 className="h-5 w-5" /> : numero}
      </span>
      <div>
        <h2 className="text-lg font-semibold">{titre}</h2>
        <p className="text-sm text-tk-muted">{aide}</p>
      </div>
    </div>
  );
}

/** Colonne d'une offre : pièces exigées (avec provenance) et pièces non exigées pour ce projet. */
function ListeOffre({ titre, icone, pieces, procedure, nature, vide }: { titre: string; icone: ReactNode; pieces: PieceSchema[]; procedure: TypeProcedure | null; nature: TypeMarche; vide?: string }) {
  const exigees = pieces.filter((p) => pieceSchemaExigee(p, { procedure, nature }));
  return (
    <section className="overflow-hidden rounded-xl border border-tk-border bg-tk-card">
      <h3 className="flex items-center justify-between gap-2 bg-[#1b5e7a] px-4 py-3 font-semibold uppercase tracking-wide text-white">
        <span className="flex items-center gap-2">{icone} {titre}</span>
        {!vide && <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs normal-case">{exigees.length} pièce{exigees.length > 1 ? 's' : ''}</span>}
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
    </section>
  );
}

export function NouveauProjetPage() {
  // Procédure choisie depuis le tableau de bord (?procedure=DPX)
  const [adresse] = useSearchParams();
  const [procedure, setProcedure] = useState<TypeProcedure | ''>(() => (TYPES_PROCEDURE as readonly string[]).includes(adresse.get('procedure') ?? '') ? adresse.get('procedure') as TypeProcedure : '');
  const [autre, setAutre] = useState('');
  const [nature, setNature] = useState<TypeMarche | ''>('');
  const choix = { procedure, autre, nature };
  const procedureFaite = procedure !== '' && (procedure !== 'AUTRE' || autre.trim() !== '');
  const pret = procedureFaite && nature !== '';
  const natureApercu: TypeMarche = nature || 'TRAVAUX';
  const toutes = [...SCHEMA_OFFRES.technique, ...SCHEMA_OFFRES.financiere].filter((p) => pieceSchemaExigee(p, { procedure: procedure || null, nature: natureApercu }));
  const compte = (o: OriginePiece) => toutes.filter((p) => p.origine === o).length;
  const bloque = (e: { preventDefault: () => void }) => { if (!pret) e.preventDefault(); };

  return (
    <div className="mx-auto w-full space-y-8">
      <PageBanner titre="Créer un nouveau projet" description="Chaque dossier de soumission est un projet. Choisissez la procédure, puis la nature du marché : l’application prépare la liste des pièces de votre dossier."
        icone={<FolderPlus className="h-5 w-5" />} />

      {/* Étape 1 · Type de procédure */}
      <section className="space-y-4">
        <Etape numero={1} titre="Quel type de procédure ?" aide="Indiqué en tête du DAO ou de l’avis (« DPX N°… », « AAO N°… », « Avis à manifestation d’intérêt »)." faite={procedureFaite} />
        {/* Liste déroulante (place réduite) ; l'explication de la procédure choisie s'affiche à côté */}
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="space-y-2">
            <select aria-label="Type de procédure" className={`${champ} text-base font-semibold`} value={procedure} onChange={(e) => setProcedure(e.target.value as TypeProcedure | '')}>
              <option value="">Choisir la procédure…</option>
              {TYPES_PROCEDURE.map((t) => <option key={t} value={t}>{t === 'AUTRE' ? AIDE_PROCEDURE.AUTRE.titre : LIBELLES_PROCEDURE[t]}</option>)}
            </select>
            {procedure === 'AUTRE' && (
              <input aria-label="Nom de la procédure" maxLength={100} autoFocus className={champ} placeholder="Nom de la procédure, ex. : Entente directe" value={autre} onChange={(e) => setAutre(e.target.value)} />
            )}
          </div>
          {procedure ? (() => {
            const Icone = ICONES_PROCEDURE[procedure];
            return (
              <div className="flex items-start gap-3 rounded-xl border border-tk-accent bg-[color-mix(in_srgb,var(--tk-accent)_10%,transparent)] p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-tk-accent text-white"><Icone className="h-5 w-5" /></span>
                <span><span className="block font-semibold">{AIDE_PROCEDURE[procedure].titre}</span><span className="block text-sm text-tk-muted">{AIDE_PROCEDURE[procedure].aide}</span></span>
              </div>
            );
          })() : <p className="flex items-center gap-2 py-2 text-sm text-tk-muted"><Info className="h-4 w-4 shrink-0" /> L’explication de la procédure s’affiche ici.</p>}
        </div>
      </section>

      {/* Étape 2 · Nature du marché */}
      <section className="space-y-4">
        <Etape numero={2} titre="Quelle est la nature du marché ?" aide="Elle décide des pièces techniques : planning et matériel pour des travaux, fiches techniques pour des fournitures." faite={nature !== ''} />
        <div role="radiogroup" aria-label="Nature du marché" className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {NATURES_MARCHE.map((n) => {
            const Icone = ICONES_NATURE[n];
            return <CarteChoix key={n} choisie={nature === n} onClick={() => setNature(n)} icone={<Icone className="h-5 w-5" />} titre={LIBELLES_NATURE[n]} aide={AIDE_NATURE[n]} />;
          })}
        </div>
      </section>

      {/* Pièces du dossier */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardList className="h-5 w-5 text-tk-accent" /> Pièces que votre dossier devra contenir</h2>
            <p className="text-sm text-tk-muted">{procedureFaite && nature ? 'Liste établie pour vos choix.' : 'Aperçu : la liste s’ajuste à vos choix ci-dessus.'} Survolez une pièce pour savoir d’où elle vient.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {(['GENEREE', 'SECOP', 'A_JOINDRE'] as const).map((o) => (
              <span key={o} className={`rounded-full px-2.5 py-1 ${COULEUR_ORIGINE[o]}`}>{compteur(compte(o), o)}</span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ListeOffre titre="Offre technique" icone={<FileSignature className="h-4 w-4" />} pieces={SCHEMA_OFFRES.technique} procedure={procedure || null} nature={natureApercu} />
          <ListeOffre titre="Offre financière" icone={<Receipt className="h-4 w-4" />} pieces={SCHEMA_OFFRES.financiere} procedure={procedure || null} nature={natureApercu}
            vide={procedure === 'AMI' ? 'Pas d’offre financière pour une manifestation d’intérêt (AMI) : seules vos références et capacités sont évaluées.' : undefined} />
        </div>
      </section>

      {/* Étape 3 · Démarrer */}
      <section className="space-y-4">
        <Etape numero={3} titre="Démarrer le projet" aide={pret ? 'Votre choix est repris dans le formulaire qui s’ouvre.' : 'Choisissez d’abord la procédure et la nature du marché.'} faite={false} />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Link to={adresseProjet('/marches/importer', choix)} aria-disabled={!pret} onClick={bloque}
            className={`flex items-start gap-3 rounded-xl border-2 border-tk-accent bg-tk-accent p-4 text-white hover:bg-tk-accent-hover ${pret ? '' : 'pointer-events-none opacity-50'}`}>
            <FileUp className="mt-0.5 h-6 w-6 shrink-0" />
            <span><span className="block text-lg font-semibold">Importer le DAO</span>
              <span className="block text-sm text-white/85">Vous avez le DAO en PDF ou Word : l’application lit le numéro, l’objet, les lots et les lignes du devis.</span></span>
          </Link>
          <Link to={adresseProjet('/marches/nouveau', choix)} aria-disabled={!pret} onClick={bloque}
            className={`flex items-start gap-3 rounded-xl border-2 border-tk-accent bg-tk-card p-4 text-tk-accent hover:bg-[color-mix(in_srgb,var(--tk-accent)_10%,transparent)] ${pret ? '' : 'pointer-events-none opacity-50'}`}>
            <PlusCircle className="mt-0.5 h-6 w-6 shrink-0" />
            <span><span className="block text-lg font-semibold">Saisir à la main</span>
              <span className="block text-sm text-tk-muted">Le DAO n’est pas lisible automatiquement : vous le joignez et saisissez vous-même le numéro, l’objet, l’autorité et la caution.</span></span>
          </Link>
        </div>
      </section>
    </div>
  );
}
