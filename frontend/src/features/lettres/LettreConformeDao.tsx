// Lettre de soumission conforme au DAO : le modèle du dossier est repris tel quel ; on renseigne uniquement les
// champs entre crochets (pré-remplis depuis l'entreprise, le marché et le devis). L'aperçu montre la lettre finale.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardPaste, FileDown, FileSearch, Loader2, RotateCcw, Save } from 'lucide-react';
import { rendreLettreDao } from '@domain/utils/lettre-modele-dao';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';

interface LettreDao {
  modele: string | null;
  paragraphes: { index: number; texte: string; consigne: boolean; optionnel: boolean; exclu: boolean }[];
  champs: { champ: string; valeur: string; propose: string }[];
  manquants: string[];
  montants: { totalHT: number; totalTTC: number };
}
const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm text-tk-text outline-none focus:border-tk-accent';
const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });

export function LettreConformeDao({ marcheId, numeroDao }: { marcheId: number; numeroDao: string }) {
  const [l, setL] = useState<LettreDao | null>(null);
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [exclus, setExclus] = useState<number[]>([]);
  const [colle, setColle] = useState('');
  const [enCours, setEnCours] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const appliquer = (x: LettreDao) => { setL(x); setValeurs(Object.fromEntries(x.champs.map((c) => [c.champ, c.valeur]))); setExclus(x.paragraphes.filter((p) => p.exclu).map((p) => p.index)); };
  useEffect(() => { fetch(`/api/marches/${marcheId}/lettre-dao`).then((r) => lireJson<LettreDao>(r)).then(appliquer).catch((e) => setMessage({ ok: false, texte: (e as Error).message })); }, [marcheId]);

  const agir = async (cle: string, p: Promise<Response>, ok?: string) => {
    setEnCours(cle); setMessage(null);
    try { appliquer(await lireJson<LettreDao>(await p)); if (ok) setMessage({ ok: true, texte: ok }); } catch (e) { setMessage({ ok: false, texte: (e as Error).message }); } finally { setEnCours(null); }
  };
  const enregistrer = () => agir('sauver', fetch(`/api/marches/${marcheId}/lettre-dao`, json('PUT', { valeurs, exclus })), 'Lettre enregistrée.');
  const telecharger = async () => {
    setEnCours('pdf');
    try {
      await lireJson(await fetch(`/api/marches/${marcheId}/lettre-dao`, json('PUT', { valeurs, exclus })));
      await telechargerFichier(`/api/marches/${marcheId}/lettre-dao.pdf`, `Lettre_soumission_${numeroDao.replace(/[^A-Za-z0-9-]+/g, '_')}.pdf`);
    } catch (e) { setMessage({ ok: false, texte: (e as Error).message }); } finally { setEnCours(null); }
  };

  const apercu = useMemo(() => (l?.modele ? rendreLettreDao(l.modele, { valeurs, exclus }) : []), [l, valeurs, exclus]);
  const vides = l?.champs.filter((c) => !valeurs[c.champ]?.trim() && !/signature\b/i.test(c.champ.replace(/date.*/i, '')) && !/minimum et maximum/i.test(c.champ)).length ?? 0;

  return (
    <section className="w-full rounded-xl border-2 border-tk-accent/60 bg-tk-card p-5">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <FileSearch className="h-5 w-5 text-tk-accent" />
        <h2 className="text-lg font-semibold">Lettre conforme au modèle du DAO</h2>
        {l?.modele && (vides
          ? <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-0.5 text-xs font-semibold text-orange-700 dark:text-orange-300"><AlertTriangle className="h-3.5 w-3.5" /> {vides} champ{vides > 1 ? 's' : ''} à renseigner</span>
          : <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Tous les champs sont renseignés</span>)}
      </div>
      <p className="mb-4 text-sm text-tk-muted">Le texte du DAO est repris mot pour mot ; seuls les champs entre crochets sont à renseigner. Cette lettre remplace la lettre standard dans le dossier final.</p>

      {message && <p role="status" className={`mb-3 text-sm ${message.ok ? 'text-emerald-600 dark:text-emerald-300' : 'text-red-600 dark:text-red-300'}`}>{message.texte}</p>}
      {!l && !message && <p className="flex items-center gap-2 text-sm text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}

      {/* Pas encore de modèle : extraction du DAO conservé, ou copier-coller */}
      {l && !l.modele && (
        <div className="space-y-3">
          <button type="button" disabled={!!enCours} onClick={() => void agir('extraire', fetch(`/api/marches/${marcheId}/lettre-dao/extraire`, { method: 'POST' }), 'Modèle repris du DAO.')}
            className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {enCours === 'extraire' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />} Reprendre le modèle depuis le DAO conservé
          </button>
          <p className="text-sm text-tk-muted">Ou copiez ici la lettre de soumission du DAO (Section III, Formulaires de soumission), crochets compris :</p>
          <textarea aria-label="Modèle de lettre du DAO" rows={8} className={champ} value={colle} onChange={(e) => setColle(e.target.value)} placeholder="Lettre de soumission de l’offre&#10;Date: [Insérer la date…]&#10;À l’attention de : [Insérer le nom complet de l’Autorité contractante]…" />
          <button type="button" disabled={!colle.trim() || !!enCours} onClick={() => void agir('coller', fetch(`/api/marches/${marcheId}/lettre-dao/modele`, json('PUT', { modele: colle })), 'Modèle enregistré.')}
            className="inline-flex items-center gap-2 rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-50"><ClipboardPaste className="h-4 w-4" /> Utiliser ce modèle</button>
        </div>
      )}

      {l?.modele && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,28rem)_1fr]">
          {/* Champs entre crochets */}
          <div className="space-y-3">
            <p className="text-xs text-tk-muted">Montant du devis : {formaterMontant(l.montants.totalTTC)} F CFA TTC · {formaterMontant(l.montants.totalHT)} F CFA HT</p>
            {l.champs.map((c) => (
              <label key={c.champ} className="block text-sm text-tk-muted">
                <span className="text-tk-text">[{c.champ}]</span>
                {/signature\b/i.test(c.champ.replace(/date.*/i, ''))
                  ? <span className="mt-1 block text-xs">Signature manuscrite sur la lettre imprimée.</span>
                  : <textarea rows={c.valeur.length > 60 ? 3 : 1} className={`${champ} mt-1 ${valeurs[c.champ]?.trim() ? '' : 'border-orange-500/60'}`} value={valeurs[c.champ] ?? ''}
                      onChange={(e) => setValeurs((v) => ({ ...v, [c.champ]: e.target.value }))} />}
                {c.propose && valeurs[c.champ] !== c.propose && <button type="button" onClick={() => setValeurs((v) => ({ ...v, [c.champ]: c.propose }))} className="mt-0.5 text-xs text-tk-accent underline">Reprendre : {c.propose.slice(0, 60)}{c.propose.length > 60 ? '…' : ''}</button>}
              </label>
            ))}
            {l.paragraphes.some((p) => p.optionnel) && (
              <div className="rounded-lg border border-tk-border p-3 text-sm">
                <p className="mb-1 font-semibold">Variantes du modèle</p>
                {l.paragraphes.filter((p) => p.optionnel).map((p) => (
                  <label key={p.index} className="flex items-start gap-2 py-1 text-tk-muted">
                    <input type="checkbox" checked={!exclus.includes(p.index)} onChange={(e) => setExclus((x) => (e.target.checked ? x.filter((i) => i !== p.index) : [...x, p.index]))} />
                    <span>{p.texte}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!enCours} onClick={() => void enregistrer()} className="inline-flex items-center gap-2 rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-60">
                {enCours === 'sauver' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer</button>
              <button type="button" disabled={!!enCours} onClick={() => void telecharger()} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {enCours === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Télécharger le PDF</button>
              <button type="button" disabled={!!enCours} title="Retirer ce modèle (retour à la lettre standard)" onClick={() => void agir('retirer', fetch(`/api/marches/${marcheId}/lettre-dao/modele`, json('PUT', { modele: null })))}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs text-tk-muted hover:text-red-500"><RotateCcw className="h-3.5 w-3.5" /> Changer de modèle</button>
            </div>
          </div>
          {/* Aperçu */}
          <div className="rounded-lg border border-tk-border bg-white p-6 text-sm leading-relaxed text-slate-900">
            {apercu.map((p, i) => (p.titre
              ? <p key={i} className="mb-4 text-center font-bold uppercase">{p.texte}</p>
              : <p key={i} className={`mb-2 text-justify ${p.manquant ? 'rounded bg-orange-100 text-orange-800' : ''}`}>{p.texte}</p>))}
          </div>
        </div>
      )}
    </section>
  );
}
