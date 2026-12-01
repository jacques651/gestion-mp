// Historique des fichiers importés : toutes les mercuriales (une version par import, la plus récente en vigueur)
// et tous les DAO importés (même sans marché créé). Un DAO qui ne sert à aucun dossier peut être supprimé.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, CheckCircle2, Database, Download, FileText, Trash2 } from 'lucide-react';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';
import type { VersionMercuriale } from '@frontend/features/mercuriale/mercuriale.api';

interface DaoImporte { id: number; nomOrigine: string; importeLe: string; numeroDao: string | null; marcheId: number | null; marcheNumero: string | null; marcheObjet: string | null }
const dateFr = (iso: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '·');
const nombre = (n: number) => new Intl.NumberFormat('fr-FR').format(n);
const carte = 'w-full overflow-x-auto rounded-xl border border-tk-border bg-tk-card';

export function FichiersImportesPage() {
  const [donnees, setDonnees] = useState<{ daos: DaoImporte[]; mercuriales: VersionMercuriale[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // Suppression d'un DAO de l'historique (refusée par le serveur s'il sert à un dossier)
  async function supprimer(d: DaoImporte) {
    if (!window.confirm(`Supprimer définitivement « ${d.nomOrigine} » de l’historique ?`)) return;
    setErreur(null);
    try {
      const r = await fetch(`/api/fichiers-importes/daos/${d.id}`, { method: 'DELETE' });
      if (!r.ok) await lireJson<never>(r);
      setDonnees((x) => (x ? { ...x, daos: x.daos.filter((y) => y.id !== d.id) } : x));
    } catch (e) { setErreur((e as Error).message); }
  }
  useEffect(() => { fetch('/api/fichiers-importes').then((r) => lireJson<{ daos: DaoImporte[]; mercuriales: VersionMercuriale[] }>(r)).then(setDonnees).catch((e) => setErreur((e as Error).message)); }, []);
  const telecharger = (url: string, nom: string) => void telechargerFichier(url, nom).catch((e) => setErreur((e as Error).message));
  const epicentres = [...new Set((donnees?.mercuriales ?? []).map((v) => v.epicentre))];

  return (
    <div className="mx-auto w-full space-y-6">
      <PageBanner titre="Fichiers importés" description="Historique de toutes les mercuriales et de tous les DAO importés : chaque fichier reste téléchargeable. Un DAO qui ne sert à aucun dossier peut être supprimé."
        icone={<Archive className="h-5 w-5" />} />
      {erreur && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}

      {/* Mercuriales */}
      <div className={carte}>
        <h2 className="flex items-center gap-2 p-4 text-lg font-semibold"><Database className="h-5 w-5 text-tk-accent" /> Mercuriales</h2>
        <p className="-mt-2 px-4 pb-3 text-sm text-tk-muted">La plus récente de chaque épicentre est <b>en vigueur</b> : c’est elle qui contrôle vos prix. Les précédentes restent consultables.</p>
        <table className="w-full text-left text-sm">
          <thead className="border-y border-tk-border text-tk-muted"><tr><th className="p-3">Épicentre</th><th className="p-3">Année</th><th className="p-3">Fichier</th><th className="p-3">Importée le</th><th className="p-3 text-right">Articles</th><th className="p-3">État</th><th className="p-3" /></tr></thead>
          <tbody>
            {donnees?.mercuriales.length === 0 && <tr><td colSpan={7} className="p-4 text-tk-muted">Aucune mercuriale importée.</td></tr>}
            {epicentres.flatMap((ep) => donnees!.mercuriales.filter((v) => v.epicentre === ep)).map((v) => (
              <tr key={`${v.id}-${v.epicentre}-${v.anneeVersion}`} className={`border-b border-tk-border last:border-0 ${v.enVigueur ? '' : 'text-tk-muted'}`}>
                <td className="p-3 font-semibold">{v.epicentre}</td><td className="p-3">{v.anneeVersion}</td><td className="p-3">{v.nomFichier}</td>
                <td className="p-3">{dateFr(v.importeLe)}</td><td className="p-3 text-right">{nombre(v.nombreArticles)}</td>
                <td className="p-3">{v.enVigueur
                  ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> En vigueur</span>
                  : <span className="rounded-full bg-tk-panel px-2 py-0.5 text-xs">Ancienne</span>}</td>
                <td className="whitespace-nowrap p-3 text-right">
                  {v.aUnFichier
                    ? <button type="button" onClick={() => telecharger(`/api/mercuriale/versions/${v.id}/fichier`, v.nomFichier)} className="inline-flex items-center gap-1 text-tk-accent"><Download className="h-4 w-4" /> Télécharger</button>
                    : <span className="text-xs text-tk-muted" title="Importée avant la conservation des fichiers">Fichier non conservé</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="p-3 text-xs text-tk-muted">Pour consulter les articles d’une ancienne version : page <Link to="/mercuriale" className="text-tk-accent underline">Mercuriale</Link>, liste « Année ».</p>
      </div>

      {/* DAO */}
      <div className={carte}>
        <h2 className="flex items-center gap-2 p-4 text-lg font-semibold"><FileText className="h-5 w-5 text-tk-accent" /> DAO importés</h2>
        <table className="w-full text-left text-sm">
          <thead className="border-y border-tk-border text-tk-muted"><tr><th className="p-3">Fichier</th><th className="p-3">Importé le</th><th className="p-3">N° du DAO</th><th className="p-3">Projet</th><th className="p-3" /></tr></thead>
          <tbody>
            {donnees?.daos.length === 0 && <tr><td colSpan={5} className="p-4 text-tk-muted">Aucun DAO importé.</td></tr>}
            {donnees?.daos.map((d) => (
              <tr key={d.id} className="border-b border-tk-border last:border-0">
                <td className="p-3 font-semibold">{d.nomOrigine}</td><td className="p-3">{dateFr(d.importeLe)}</td><td className="p-3">{d.numeroDao ?? '·'}</td>
                <td className="p-3">{d.marcheId ? <Link to={`/marches/${d.marcheId}`} className="text-tk-accent underline">{d.marcheNumero}</Link> : <span className="text-tk-muted">Aucun projet créé</span>}
                  {d.marcheObjet && <span className="block text-xs text-tk-muted line-clamp-1">{d.marcheObjet}</span>}</td>
                <td className="whitespace-nowrap p-3 text-right">
                  <button type="button" onClick={() => telecharger(`/api/fichiers-importes/daos/${d.id}/fichier`, d.nomOrigine)} className="inline-flex items-center gap-1 text-tk-accent"><Download className="h-4 w-4" /> Télécharger</button>
                  <button type="button" onClick={() => void supprimer(d)} aria-label={`Supprimer ${d.nomOrigine}`} className="ml-4 inline-flex items-center gap-1 text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /> Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Lien vers l'historique, affiché sur les pages Mercuriale, Importer un DAO et Dossiers. */
export function LienFichiersImportes({ texte = 'Historique des fichiers importés (mercuriales et DAO)' }: { texte?: string }) {
  return <Link to="/fichiers-importes" className="inline-flex items-center gap-1.5 text-sm font-semibold text-tk-accent hover:underline"><Archive className="h-4 w-4" /> {texte}</Link>;
}
