// Fiche de l'entreprise · étape « Logo, en-tête et fiscalité » : logo (lettre, page de garde, CV), texte d'en-tête,
// régime d'imposition (HT/TTC de la lettre et du devis) et statut de jeune PME.
import { useEffect, useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Save, Trash2 } from 'lucide-react';
import type { EntrepriseDetail } from '@domain/entities';
import { EnteteEntreprise } from '@frontend/features/parametres/EnteteEntreprise';
import { TextesTypes } from '@frontend/features/parametres/TextesTypes';
import { envoyerLogo, majEntreprise, supprimerLogo, TAILLE_MAX_LOGO, urlLogo } from '@frontend/features/parametres/entreprise.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

export function IdentiteVisuelle({ entreprise, onChange }: { entreprise: EntrepriseDetail; onChange: (e: EntrepriseDetail) => void }) {
  const [apercuLogo, setApercuLogo] = useState<string | null>(null);
  const [logoEnCours, setLogoEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [regime, setRegime] = useState(entreprise.regimeImposition);
  const [jeunePme, setJeunePme] = useState(entreprise.statutJeunePme);
  const [fiscal, setFiscal] = useState<'attente' | 'encours' | 'fait'>('attente');

  // Partie 5 · Logo : aperçu (URL locale), envoi, suppression
  useEffect(() => {
    if (!entreprise.aUnLogo) { setApercuLogo(null); return; }
    let url: string | null = null;
    void urlLogo().then((u) => { url = u; setApercuLogo(u); });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [entreprise.aUnLogo, logoEnCours]);
  async function choisirLogo(fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    if (!/^image\/(png|jpeg)$/.test(fichier.type)) return setErreur('Choisissez une image PNG ou JPG.');
    if (fichier.size > TAILLE_MAX_LOGO) return setErreur('Logo trop volumineux (1 Mo maximum).');
    setLogoEnCours(true);
    try { onChange(await envoyerLogo(fichier)); } catch (e) { setErreur((e as Error).message); } finally { setLogoEnCours(false); }
  }
  async function retirerLogo() {
    setLogoEnCours(true);
    try { await supprimerLogo(); onChange({ ...entreprise, aUnLogo: false }); } catch (e) { setErreur((e as Error).message); } finally { setLogoEnCours(false); }
  }
  async function enregistrerFiscalite() {
    setFiscal('encours'); setErreur(null);
    try { onChange(await majEntreprise({ regimeImposition: regime, statutJeunePme: jeunePme } as Partial<EntrepriseDetail>)); setFiscal('fait'); }
    catch (e) { setErreur((e as Error).message); setFiscal('attente'); }
  }

  return (
    <div className="space-y-5">
      <div className="flex w-full flex-col gap-4 rounded-xl border border-tk-border p-4 sm:flex-row sm:items-center">
        <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-tk-border bg-white">
          {apercuLogo ? <img src={apercuLogo} alt="Logo de l’entreprise" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-slate-500">Aucun logo</span>}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-semibold">Logo</p>
          <p className="text-sm text-tk-muted">PNG ou JPG, 1 Mo maximum. Il apparaît en haut de la lettre de soumission, des CV et sur la page de garde.</p>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel hover:text-tk-accent">
              {logoEnCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {entreprise.aUnLogo ? 'Remplacer le logo' : 'Importer un logo'}
              <input type="file" accept="image/png,image/jpeg" className="hidden" disabled={logoEnCours} onChange={(e) => { void choisirLogo(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {entreprise.aUnLogo && (
              <button type="button" onClick={() => void retirerLogo()} disabled={logoEnCours} className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel hover:text-red-500">
                <Trash2 className="h-4 w-4" /> Retirer</button>
            )}
          </div>
        </div>
      </div>

      {/* Partie 4 · Texte d'en-tête des documents */}
      <EnteteEntreprise />

      <div className="grid grid-cols-1 gap-4 rounded-xl border border-tk-border p-4 md:grid-cols-2">
        <p className="font-semibold md:col-span-2">Fiscalité</p>
        <label className="text-sm text-tk-muted">Régime d’imposition
          <select className={`${champ} mt-1`} value={regime} onChange={(e) => { setRegime(e.target.value as typeof regime); setFiscal('attente'); }}>
            <option value="RNI">RNI (TVA 18 %)</option>
            <option value="CSI">CSI (sans TVA)</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-end text-sm text-tk-muted">
          <input type="checkbox" checked={jeunePme} onChange={(e) => { setJeunePme(e.target.checked); setFiscal('attente'); }} /> Jeune PME
        </label>
        <div className="flex items-center gap-3 md:col-span-2">
          <button type="button" disabled={fiscal === 'encours'} onClick={() => void enregistrerFiscalite()} className="inline-flex items-center gap-2 rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-60">
            {fiscal === 'encours' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer la fiscalité</button>
          {fiscal === 'fait' && <span className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Enregistré</span>}
        </div>
      </div>
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
      {/* Dossier modèle · textes types (méthode, organisation, ESSS) */}
      <TextesTypes />
    </div>
  );
}
