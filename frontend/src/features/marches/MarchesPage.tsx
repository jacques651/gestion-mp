// Partie 8 · Liste des marchés et vérification automatique du dossier SECOP
import { useCallback, useEffect, useMemo, useState } from 'react';
import { filtrerSoumissions, type FiltresSoumissions as Filtres } from '@domain/rules/filtres-soumissions.rules';
import { FiltresSoumissions } from '@frontend/features/marches/FiltresSoumissions';
import { PastilleCompletude } from '@frontend/features/dossier/PastilleCompletude';
import { getCompletudes } from '@frontend/features/dossier/checklist.api';
import type { CompletudeMarche } from '@domain/rules/dossier.rules';
import { Link, useNavigate } from 'react-router-dom';
import { Briefcase, Plus, Loader2, ClipboardCheck } from 'lucide-react';
import { LIBELLES_PIECE, type EntrepriseResume, type MarcheVue } from '@domain/entities';
import type { VerificationDossier } from '@domain/rules/secop.rules';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { nettoyerTexte } from '@domain/utils/texte';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { getMarches, verifierDossier } from '@frontend/features/marches/marches.api';
import { listerEntreprises } from '@frontend/features/secop/secop.api';

type EtatVerif = { chargement: true } | { resultat: VerificationDossier } | { erreur: string };

const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function BadgeDossier({ etat }: { etat?: EtatVerif }) {
  if (!etat) return <span className="text-tk-muted">Non vérifié</span>;
  if ('chargement' in etat) return <Loader2 className="h-4 w-4 animate-spin text-tk-muted" />;
  if ('erreur' in etat) return <span className="text-xs text-red-600 dark:text-red-300">{etat.erreur}</span>;
  const r = etat.resultat;
  if (r.complet) {
    return <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Complet</span>;
  }
  return (
    <div className="space-y-1">
      <span className="rounded-full border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-xs font-semibold text-red-700 dark:text-red-300">Incomplet</span>
      <ul className="text-xs text-red-700 dark:text-red-300">
        {r.piecesManquantes.map((t) => <li key={t}>Manquante : {LIBELLES_PIECE[t]}</li>)}
        {r.piecesExpirees.map((t) => <li key={t}>Expirée à la date limite : {LIBELLES_PIECE[t]}</li>)}
      </ul>
    </div>
  );
}

export function MarchesPage() {
  const [marches, setMarches] = useState<MarcheVue[] | null>(null);
  const [entreprises, setEntreprises] = useState<EntrepriseResume[]>([]);
  const [verifs, setVerifs] = useState<Record<number, EtatVerif>>({});
  const navigate = useNavigate();
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  // Partie 5 (refonte) · Filtres : statut, type, échéance, autorité
  const [filtres, setFiltres] = useState<Filtres>({});
  // Étape 1 · Complétude des dossiers (pastille et filtre « Incomplets »)
  const [completudes, setCompletudes] = useState<Record<number, CompletudeMarche>>({});
  const [incompletsSeuls, setIncompletsSeuls] = useState(false);
  useEffect(() => { getCompletudes().then((l) => setCompletudes(Object.fromEntries(l.map((c) => [c.marcheId, c])))).catch(() => setCompletudes({})); }, [marches]);
  const visibles = useMemo(() => (marches ? filtrerSoumissions(marches, filtres).filter((m) => !incompletsSeuls || completudes[m.id]?.complet === false) : null), [marches, filtres, incompletsSeuls, completudes]);
  const statuts = useMemo(() => [...new Set((marches ?? []).map((m) => m.statutSoumission ?? 'BROUILLON'))].sort(), [marches]);
  const autorites = useMemo(() => [...new Set((marches ?? []).map((m) => nettoyerTexte(m.autoriteContractante).replace(/\s+/g, ' ').trim()))].sort(), [marches]);

  // Partie 25.1 · Chargement : en cas d'erreur (licence, réseau…) on sort de l'état « Chargement… »
  const charger = useCallback(async () => {
    setErreurChargement(null);
    setMarches(null);
    try {
      const [m, e] = await Promise.all([getMarches(), listerEntreprises()]);
      setMarches(m);
      setEntreprises(e);
    } catch (e) {
      setErreurChargement(e);
      setMarches([]);
    }
  }, []);
  useEffect(() => { void charger(); }, [charger]);

  async function verifier(id: number) {
    setVerifs((v) => ({ ...v, [id]: { chargement: true } }));
    try {
      const resultat = await verifierDossier(id);
      setVerifs((v) => ({ ...v, [id]: { resultat } }));
    } catch (e) {
      setVerifs((v) => ({ ...v, [id]: { erreur: (e as Error).message } }));
    }
  }

  return (
    <div className="max-w-6xl space-y-6">
      <PageBanner titre="Soumissions" description="Suivi des appels d'offres et vérification du dossier administratif à la date limite de dépôt"
        icone={<Briefcase className="h-5 w-5" />} />

      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} onReessayer={charger} />}

      <div className="flex justify-end">
        {entreprises.length === 0 && marches !== null && erreurChargement == null ? (
          <p className="text-sm text-tk-muted">
            Aucune entreprise n'est rattachée à votre compte. Voir <Link to="/secop" className="text-tk-accent underline">Dossier Administratif (SECOP)</Link>.
          </p>
        ) : (
          <button type="button" onClick={() => navigate('/marches/nouveau')} disabled={!entreprises.length}
            className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
            <Plus className="h-4 w-4" /> Créer un marché
          </button>
        )}
      </div>

      {marches && marches.length > 0 && (
        <FiltresSoumissions valeur={filtres} onChange={setFiltres} statuts={statuts} autorites={autorites} nombre={visibles?.length ?? 0} total={marches.length}
          incompletsSeuls={incompletsSeuls} onIncompletsSeuls={setIncompletsSeuls} />
      )}

      {/* Partie 8 · Tableau compact : largeurs fixes, textes longs sur 2 lignes au plus (texte complet au survol) */}
      <div className="overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
        <table className="w-full min-w-[56rem] table-fixed text-left text-sm">
          <colgroup>
            <col className="w-[13%]" /><col className="w-[22%]" /><col className="w-[22%]" /><col className="w-[10%]" />
            <col className="w-[10%]" /><col className="w-[10%]" /><col className="w-[13%]" />
          </colgroup>
          <thead className="border-b border-tk-border text-tk-muted">
            <tr>
              <th className="px-3 py-2">Numéro DAO</th><th className="px-3 py-2">Autorité</th><th className="px-3 py-2">Objet</th>
              <th className="px-3 py-2">Entreprise</th><th className="px-3 py-2">Date limite</th><th className="px-3 py-2">Caution</th>
              <th className="px-3 py-2">Statut</th>
            </tr>
          </thead>
          <tbody>
            {marches === null && <tr><td colSpan={7} className="p-4 text-tk-muted">Chargement…</td></tr>}
            {erreurChargement != null && <tr><td colSpan={7} className="p-4 text-red-600 dark:text-red-300">Erreur de chargement</td></tr>}
            {marches?.length === 0 && erreurChargement == null && <tr><td colSpan={7} className="p-4 text-tk-muted">Aucun marché enregistré.</td></tr>}
            {marches && marches.length > 0 && visibles?.length === 0 && <tr><td colSpan={7} className="p-4 text-tk-muted">Aucun marché ne correspond aux filtres.</td></tr>}
            {visibles?.map((m) => {
              // Partie 3.1 · Nettoyage à l'affichage (données anciennes non migrées)
              const autorite = nettoyerTexte(m.autoriteContractante).replace(/\s*\n\s*/g, ' ');
              const objet = nettoyerTexte(m.objetMarche).replace(/\s*\n\s*/g, ' ');
              return (
                <tr key={m.id} className="border-b border-tk-border align-top last:border-0 hover:bg-tk-panel/50">
                  <td className="px-3 py-2 font-semibold">
                    <Link to={`/marches/${m.id}`} title={m.numeroDao} className="line-clamp-2 break-words text-tk-accent hover:underline">{nettoyerTexte(m.numeroDao)}</Link>
                  </td>
                  <td className="px-3 py-2"><p className="line-clamp-2 break-words" title={autorite}>{autorite}</p></td>
                  <td className="px-3 py-2"><p className="line-clamp-2 break-words" title={objet}>{objet}</p></td>
                  <td className="px-3 py-2"><p className="truncate" title={m.entrepriseNom ?? undefined}>{m.entrepriseNom ?? <span className="text-tk-muted">Non liée</span>}</p></td>
                  <td className="px-3 py-2 text-xs">{m.dateLimiteDepot ? dateHeure(m.dateLimiteDepot) : '·'}</td>
                  <td className="px-3 py-2 text-xs">{formaterMontant(m.montantCautionExige)} FCFA</td>
                  <td className="space-y-1 px-3 py-2">
                    {completudes[m.id] && <PastilleCompletude c={completudes[m.id]} />}
                    <div><BadgeDossier etat={verifs[m.id]} /></div>
                    <button type="button" onClick={() => verifier(m.id)} title="Vérifier le dossier administratif à la date limite"
                      className="inline-flex items-center gap-1 rounded-md border border-tk-border px-2 py-1 text-xs hover:bg-tk-panel hover:text-tk-accent">
                      <ClipboardCheck className="h-3.5 w-3.5" /> Vérifier
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>



    </div>
  );
}
