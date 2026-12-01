// Partie 10 du manuel (Checklist) · Dossiers : un dossier complet (ZIP, enveloppes A, B, C) par marché
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, FileImage, FolderDown, Loader2, PenLine } from 'lucide-react';
import type { MarcheVue } from '@domain/entities';
import { court, uneLigne } from '@domain/utils/texte';
import { ArchivesEntreprise } from '@frontend/features/dossiers/ArchivesMarche';
import { LienFichiersImportes } from '@frontend/features/dossiers/FichiersImportesPage';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Explication } from '@frontend/components/Aide';
import { getMarches, telechargerDossierComplet } from '@frontend/features/marches/marches.api';

const dateFr = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function DossiersPage({ marchesInitiaux }: { marchesInitiaux?: MarcheVue[] }) {
  const [marches, setMarches] = useState<MarcheVue[] | null>(marchesInitiaux ?? null);
  const [enCours, setEnCours] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { if (!marchesInitiaux) getMarches().then(setMarches).catch((e) => { setErreur(e.message); setMarches([]); }); }, [marchesInitiaux]);

  async function telecharger(m: MarcheVue) {
    setEnCours(m.id); setErreur(null);
    try { await telechargerDossierComplet(m.id, m.numeroDao); } catch (e) { setErreur(`${uneLigne(m.numeroDao)} : ${(e as Error).message}`); }
    finally { setEnCours(null); }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <PageBanner titre="Dossiers" description="Dossier complet de chaque marché, prêt à imprimer" icone={<Archive className="h-5 w-5" />} />
      {/* Historique · toutes les mercuriales et tous les DAO importés restent téléchargeables */}
      <LienFichiersImportes />
      <Explication>
        Le dossier complet réunit, par enveloppe, la page de garde, la lettre de soumission, la checklist, les CV des
        experts, les références, le BPU et le DQE. Vérifiez la lettre et la page de garde avant de le télécharger.
      </Explication>
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
      <ul className="divide-y divide-tk-border overflow-hidden rounded-xl border border-tk-border bg-tk-card">
        {marches === null && <li className="p-4 text-tk-muted"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Chargement…</li>}
        {marches?.length === 0 && <li className="p-4 text-tk-muted">Aucun marché : commencez par <Link to="/marches/importer" className="text-tk-accent underline">importer un DAO</Link>.</li>}
        {marches?.map((m) => (
          <li key={m.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <Link to={`/marches/${m.id}`} className="font-semibold text-tk-accent hover:underline">{uneLigne(m.numeroDao)}</Link>
              <p className="text-sm" title={uneLigne(m.objetMarche)}>{court(uneLigne(m.objetMarche), 90)}</p>
              <p className="text-xs text-tk-muted">Date limite : {m.dateLimiteDepot ? dateFr(m.dateLimiteDepot) : 'non renseignée'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/marches/${m.id}/lettre`} className="inline-flex items-center gap-1.5 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel hover:text-tk-accent"><PenLine className="h-4 w-4" /> Lettre</Link>
              <Link to="/page-de-garde" className="inline-flex items-center gap-1.5 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel hover:text-tk-accent"><FileImage className="h-4 w-4" /> Page de garde</Link>
              <button type="button" onClick={() => telecharger(m)} disabled={enCours === m.id}
                className="inline-flex items-center gap-1.5 rounded-lg bg-tk-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
                {enCours === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderDown className="h-4 w-4" />} Dossier complet (ZIP)
              </button>
            </div>
          </li>
        ))}
      </ul>
      {/* Archives · Dossiers montés enregistrés (versions figées avec tous leurs éléments) */}
      <ArchivesEntreprise />
    </div>
  );
}
