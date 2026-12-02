// Conformité au DAO : ordre des pièces établi par le DAO (ajustable) et CV des experts au modèle du DAO
// (seuls les champs entre crochets sont à renseigner ; le texte du modèle est repris tel quel).
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, FileDown, FileSearch, ListOrdered, Loader2, Save, UserRound } from 'lucide-react';
import { LIBELLES_RUBRIQUES, type OrdreDao } from '@domain/utils/modeles-dao';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';
import { listerExperts } from '@frontend/features/experts/experts.api';
import type { ProfilDao } from '@domain/utils/profil-dao';
import { ProfilDaoPanneau, type Comparaison } from '@frontend/features/dossier/ProfilDaoPanneau';
import { FormulairesDao } from '@frontend/features/dossier/FormulairesDao';

interface Etat { aUnDao: boolean; lettre: boolean; cv: boolean; ordre: OrdreDao; profil?: ProfilDao | null; comparaison?: Comparaison | null }
interface CvDao { modele: string | null; champs: { champ: string; valeur: string }[]; manquants: string[] }
const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm text-tk-text outline-none focus:border-tk-accent';

function ListeOrdre({ titre, codes, onChange }: { titre: string; codes: string[]; onChange: (c: string[]) => void }) {
  const deplacer = (i: number, d: number) => { const c = [...codes]; [c[i], c[i + d]] = [c[i + d], c[i]]; onChange(c); };
  return (
    <div className="rounded-lg border border-tk-border p-3">
      <p className="mb-2 text-sm font-semibold">{titre}</p>
      {!codes.length && <p className="text-xs text-tk-muted">Ordre non trouvé dans le DAO : l’ordre par défaut s’applique.</p>}
      <ol className="space-y-1 text-sm">
        {codes.map((c, i) => (
          <li key={c} className="flex items-center gap-2">
            <span className="w-6 text-right text-tk-muted">{i + 1}.</span><span className="flex-1">{LIBELLES_RUBRIQUES[c] ?? c}</span>
            <button type="button" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(i, -1)} className="disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
            <button type="button" aria-label="Descendre" disabled={i === codes.length - 1} onClick={() => deplacer(i, 1)} className="disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ConformiteDao({ marcheId }: { marcheId: number }) {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [experts, setExperts] = useState<{ id: number; nomComplet: string; postePropose: string }[]>([]);
  const [expertId, setExpertId] = useState<number | null>(null);
  const [cv, setCv] = useState<CvDao | null>(null);
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [colle, setColle] = useState('');
  const [enCours, setEnCours] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  useEffect(() => {
    fetch(`/api/marches/${marcheId}/conformite-dao`).then((r) => lireJson<Etat>(r)).then(setEtat).catch(() => setEtat(null));
    listerExperts().then((l) => { setExperts(l); setExpertId(l[0]?.id ?? null); }).catch(() => setExperts([]));
  }, [marcheId]);
  useEffect(() => {
    if (!expertId || !etat?.cv) { setCv(null); return; }
    fetch(`/api/marches/${marcheId}/cv-dao/${expertId}`).then((r) => lireJson<CvDao>(r)).then((c) => { setCv(c); setValeurs(Object.fromEntries(c.champs.map((x) => [x.champ, x.valeur]))); }).catch(() => setCv(null));
  }, [marcheId, expertId, etat?.cv]);

  const agir = async <T,>(cle: string, f: () => Promise<T>, ok?: string) => {
    setEnCours(cle); setMessage(null);
    try { const r = await f(); if (ok) setMessage({ ok: true, texte: ok }); return r; } catch (e) { setMessage({ ok: false, texte: (e as Error).message }); return null; } finally { setEnCours(null); }
  };
  const lire = () => agir('lire', async () => setEtat(await lireJson<Etat>(await fetch(`/api/marches/${marcheId}/conformite-dao/lire`, { method: 'POST' }))), 'DAO lu : modèles et ordre des pièces repris.');
  const ordre = (o: OrdreDao) => agir('ordre', async () => setEtat(await lireJson<Etat>(await fetch(`/api/marches/${marcheId}/conformite-dao/ordre`, json('PUT', o)))));
  const modeleCv = (modele: string | null) => agir('modele', async () => setEtat(await lireJson<Etat>(await fetch(`/api/marches/${marcheId}/conformite-dao/modele-cv`, json('PUT', { modele })))), modele ? 'Modèle de CV enregistré.' : undefined);
  const sauverCv = () => agir('cv', async () => { const c = await lireJson<CvDao>(await fetch(`/api/marches/${marcheId}/cv-dao/${expertId}`, json('PUT', { valeurs }))); setCv(c); }, 'CV enregistré.');
  const pdfCv = () => agir('pdf', async () => {
    await lireJson(await fetch(`/api/marches/${marcheId}/cv-dao/${expertId}`, json('PUT', { valeurs })));
    const x = experts.find((e) => e.id === expertId);
    await telechargerFichier(`/api/marches/${marcheId}/cv-dao/${expertId}/pdf`, `CV_${(x?.nomComplet ?? 'expert').replace(/[^A-Za-z0-9-]+/g, '_')}.pdf`);
  });

  if (!etat) return null;
  const visibles = cv?.champs.filter((c) => !/signature\b/i.test(c.champ.replace(/date.*/i, ''))) ?? [];
  return (
    <div className="w-full space-y-4 rounded-xl border-2 border-tk-accent/60 bg-tk-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <FileSearch className="h-5 w-5 text-tk-accent" /><h2 className="flex-1 text-lg font-semibold">Conformité au DAO</h2>
        <button type="button" disabled={!!enCours || !etat.aUnDao} onClick={() => void lire()} title={etat.aUnDao ? '' : 'Joignez d’abord le DAO du dossier'}
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {enCours === 'lire' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />} Lire le DAO</button>
      </div>
      <p className="text-sm text-tk-muted">Le dossier final suit l’ordre des pièces établi par le DAO, et les CV reprennent mot pour mot le modèle du DAO : seuls les champs entre crochets sont à renseigner.</p>
      {message && <p role="status" className={`text-sm ${message.ok ? 'text-emerald-600 dark:text-emerald-300' : 'text-red-600 dark:text-red-300'}`}>{message.texte}</p>}

      {/* Profil du DAO : la ligne de conduite du dossier */}
      {etat.profil ? <ProfilDaoPanneau profil={etat.profil} comparaison={etat.comparaison ?? null}
        onEnregistrer={async (d) => { await agir('profil', async () => setEtat(await lireJson<Etat>(await fetch(`/api/marches/${marcheId}/conformite-dao/profil`, json('PUT', d)))), 'Profil enregistré.'); }} />
        : <p className="text-sm text-tk-muted">Profil du DAO pas encore lu : cliquez sur « Lire le DAO » (il est aussi lu automatiquement à la première génération du dossier final).</p>}

      {/* Formulaires de la Section III au modèle du DAO : champs entre crochets à renseigner */}
      {etat.profil && <FormulairesDao key={JSON.stringify(Object.keys(etat.profil.modeles ?? {}))} marcheId={marcheId} />}

      <div>
        <p className="mb-2 flex items-center gap-2 font-semibold"><ListOrdered className="h-4 w-4 text-tk-accent" /> Ordre des pièces</p>
        <div className="grid gap-3 md:grid-cols-2">
          <ListeOrdre titre="Offre technique" codes={etat.ordre.technique} onChange={(c) => void ordre({ ...etat.ordre, technique: c })} />
          <ListeOrdre titre="Offre financière" codes={etat.ordre.financiere} onChange={(c) => void ordre({ ...etat.ordre, financiere: c })} />
        </div>
      </div>

      <div>
        <p className="mb-2 flex items-center gap-2 font-semibold"><UserRound className="h-4 w-4 text-tk-accent" /> CV du personnel au modèle du DAO</p>
        {!etat.cv ? (
          <div className="space-y-2">
            <p className="text-sm text-tk-muted">Modèle de CV non trouvé. Lisez le DAO, ou copiez ici le modèle de CV du DAO, crochets compris :</p>
            <textarea aria-label="Modèle de CV du DAO" rows={6} className={champ} value={colle} onChange={(e) => setColle(e.target.value)} />
            <button type="button" disabled={!colle.trim() || !!enCours} onClick={() => void modeleCv(colle)} className="rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-50">Utiliser ce modèle</button>
          </div>
        ) : (
          <div className="space-y-3">
            <select aria-label="Expert" className={champ} value={expertId ?? ''} onChange={(e) => setExpertId(Number(e.target.value))}>
              {experts.map((x) => <option key={x.id} value={x.id}>{x.nomComplet} · {x.postePropose}</option>)}
            </select>
            {!experts.length && <p className="text-sm text-tk-muted">Aucun expert enregistré.</p>}
            {visibles.map((c) => (
              <div key={c.champ} className="text-sm">
                <p className="text-tk-text">[{c.champ}]</p>
                <textarea aria-label={c.champ} rows={c.valeur.includes('\n') || c.valeur.length > 60 ? 3 : 1} className={`${champ} mt-1 ${valeurs[c.champ]?.trim() ? '' : 'border-orange-500/60'}`}
                  value={valeurs[c.champ] ?? ''} onChange={(e) => setValeurs((v) => ({ ...v, [c.champ]: e.target.value }))} />
              </div>
            ))}
            {expertId && (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!!enCours} onClick={() => void sauverCv()} className="inline-flex items-center gap-2 rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-60"><Save className="h-4 w-4" /> Enregistrer</button>
                <button type="button" disabled={!!enCours} onClick={() => void pdfCv()} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                  {enCours === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} CV au format du DAO</button>
                <button type="button" disabled={!!enCours} onClick={() => void modeleCv(null)} className="px-2 text-xs text-tk-muted hover:text-red-500">Changer de modèle</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
