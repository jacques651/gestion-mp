// Archives · Détail marché : DAO d'origine et versions enregistrées du dossier monté (avec tous ses éléments)
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, FileDown, Loader2, Paperclip, Save, Trash2 } from 'lucide-react';
import type { ArchiveDossier } from '@domain/entities';
import { archiverDossier, joindreDao, listerArchives, supprimerArchive, telechargerArchive, telechargerDao } from '@frontend/features/dossiers/archives.api';

const champ = 'rounded-lg border border-tk-border bg-tk-panel px-3 py-1.5 text-sm text-tk-text outline-none focus:border-tk-accent';
export const tailleLisible = (o: number) => (o > 1048576 ? `${(o / 1048576).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`);
export const dateHeure = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function ArchivesMarche({ marcheId, daoNomOrigine, lieu, initiales, onErreur }: { marcheId: number; daoNomOrigine?: string | null; lieu?: string; initiales?: ArchiveDossier[]; onErreur: (m: string) => void }) {
  const [archives, setArchives] = useState<ArchiveDossier[]>(initiales ?? []);
  const [libelle, setLibelle] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [dao, setDao] = useState(daoNomOrigine ?? null);
  useEffect(() => setDao(daoNomOrigine ?? null), [daoNomOrigine]);
  const charger = useCallback(() => listerArchives(marcheId).then(setArchives).catch(() => undefined), [marcheId]);
  useEffect(() => { if (!initiales) void charger(); }, [charger, initiales]);

  async function enregistrer() {
    setEnCours(true);
    try { await archiverDossier(marcheId, libelle, lieu); setLibelle(''); await charger(); } catch (e) { onErreur((e as Error).message); } finally { setEnCours(false); }
  }

  return (
    <section aria-label="Archives du dossier" className="space-y-3 rounded-xl border border-tk-border bg-tk-card p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Archive className="h-4 w-4" /> Dossier monté · enregistrements</h2>
      <p className="text-xs text-tk-muted">Chaque enregistrement fige une version complète : DAO d’origine, offres technique et financière (ORIGINAL et COPIE), dossier par enveloppes, mercuriale utilisée, pièces jointes et données du marché.</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-tk-muted">DAO d’origine :</span>
        {dao ? <button type="button" onClick={() => void telechargerDao(marcheId, dao).catch((e) => onErreur((e as Error).message))} className="inline-flex items-center gap-1 text-tk-accent underline"><FileDown className="h-4 w-4" /> {dao}</button>
          : <span className="text-orange-700 dark:text-orange-300">non conservé</span>}
        <label className="inline-flex cursor-pointer items-center gap-1 text-tk-accent"><Paperclip className="h-4 w-4" /> {dao ? 'Remplacer' : 'Joindre le DAO'}
          <input type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (f) void joindreDao(marcheId, f).then((r) => setDao(r.daoNomOrigine)).catch((err) => onErreur((err as Error).message));
          }} /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Libellé de l’enregistrement" maxLength={200} placeholder="Libellé (ex. version déposée le 15/12)" className={`${champ} min-w-64 flex-1`} value={libelle} onChange={(e) => setLibelle(e.target.value)} />
        <button type="button" onClick={() => void enregistrer()} disabled={enCours} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer le dossier monté
        </button>
      </div>
      {archives.length > 0 && (
        <ul className="divide-y divide-tk-border text-sm">
          {archives.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="font-semibold">Version {a.version}</span>
              <span className="text-tk-muted">{dateHeure(a.creeLe)}{a.libelle ? ` · ${a.libelle}` : ''} · {a.completude} % · {tailleLisible(a.taille)}</span>
              <button type="button" onClick={() => void telechargerArchive(a).catch((e) => onErreur((e as Error).message))} className="ml-auto inline-flex items-center gap-1 text-tk-accent"><FileDown className="h-4 w-4" /> Télécharger</button>
              <button type="button" title="Supprimer cette version" onClick={() => { if (window.confirm(`Supprimer la version ${a.version} ?`)) void supprimerArchive(a.id).then(charger).catch((e) => onErreur((e as Error).message)); }}
                className="text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Page « Dossiers » : tous les dossiers montés enregistrés de l'entreprise. */
export function ArchivesEntreprise({ initiales }: { initiales?: ArchiveDossier[] }) {
  const [archives, setArchives] = useState<ArchiveDossier[]>(initiales ?? []);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { if (!initiales) void listerArchives().then(setArchives).catch((e) => setErreur((e as Error).message)); }, [initiales]);
  return (
    <section aria-label="Dossiers montés enregistrés" className="w-full space-y-3 rounded-xl border border-tk-border bg-tk-card p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Archive className="h-4 w-4" /> Dossiers montés enregistrés</h2>
      {archives.length === 0 && <p className="text-sm text-tk-muted">Aucun dossier enregistré. Sur le Détail d’un marché, cliquez sur « Enregistrer le dossier monté ».</p>}
      <ul className="divide-y divide-tk-border text-sm">
        {archives.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
            <Link to={`/marches/${a.marcheId}`} className="font-semibold text-tk-accent underline">{a.numeroDao}</Link>
            <span className="max-w-md truncate text-tk-muted" title={a.objetMarche}>{a.objetMarche}</span>
            <span className="text-tk-muted">v{a.version} · {dateHeure(a.creeLe)}{a.libelle ? ` · ${a.libelle}` : ''} · {a.completude} %</span>
            <button type="button" onClick={() => void telechargerArchive(a).catch((e) => setErreur((e as Error).message))} className="ml-auto inline-flex items-center gap-1 text-tk-accent"><FileDown className="h-4 w-4" /> Télécharger</button>
          </li>
        ))}
      </ul>
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </section>
  );
}
