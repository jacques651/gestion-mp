// Partie 5 du manuel · Paramètres de l'entreprise (papier en-tête, caution, signataire)
import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Loader2, Save, CheckCircle2, ImagePlus, Trash2 } from 'lucide-react';
import type { EntrepriseDetail } from '@domain/entities';
import { LiensReferences } from '@frontend/features/references/LiensReferences';
import { RenseignementsSociete } from '@frontend/features/parametres/RenseignementsSociete';
import { EnteteEntreprise } from '@frontend/features/parametres/EnteteEntreprise';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { envoyerLogo, getEntreprise, majEntreprise, supprimerLogo, TAILLE_MAX_LOGO, urlLogo } from '@frontend/features/parametres/entreprise.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent disabled:opacity-70';

type Formulaire = Record<'raisonSociale' | 'ifu' | 'rccm' | 'adresse' | 'telephone' | 'email' | 'banqueCaution' | 'qualiteSignataire' | 'regimeImposition', string> & { statutJeunePme: boolean };

const versFormulaire = (e: EntrepriseDetail): Formulaire => ({
  raisonSociale: e.raisonSociale, ifu: e.ifu ?? '', rccm: e.rccm ?? '', adresse: e.adresse ?? '', telephone: e.telephone ?? '', email: e.email ?? '',
  banqueCaution: e.banqueCaution ?? '', qualiteSignataire: e.qualiteSignataire ?? '', regimeImposition: e.regimeImposition, statutJeunePme: e.statutJeunePme,
});

export function EntreprisePage() {
  const [entreprise, setEntreprise] = useState<EntrepriseDetail | null>(null);
  const [f, setF] = useState<Formulaire | null>(null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);

  useEffect(() => {
    getEntreprise().then((e) => { setEntreprise(e); setF(versFormulaire(e)); }).catch(setErreurChargement);
  }, []);

  // Partie 5 · Logo : aperçu (URL locale), envoi, suppression
  const [apercuLogo, setApercuLogo] = useState<string | null>(null);
  const [logoEnCours, setLogoEnCours] = useState(false);
  const [erreurLogo, setErreurLogo] = useState<string | null>(null);
  useEffect(() => {
    if (!entreprise?.aUnLogo) { setApercuLogo(null); return; }
    let url: string | null = null;
    void urlLogo().then((u) => { url = u; setApercuLogo(u); });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [entreprise?.aUnLogo, logoEnCours]);
  async function choisirLogo(fichier: File | undefined) {
    if (!fichier) return;
    setErreurLogo(null);
    if (!/^image\/(png|jpeg)$/.test(fichier.type)) return setErreurLogo('Choisissez une image PNG ou JPG.');
    if (fichier.size > TAILLE_MAX_LOGO) return setErreurLogo('Logo trop volumineux (1 Mo maximum).');
    setLogoEnCours(true);
    try { setEntreprise(await envoyerLogo(fichier)); } catch (e) { setErreurLogo((e as Error).message); } finally { setLogoEnCours(false); }
  }
  async function retirerLogo() {
    setLogoEnCours(true);
    try { await supprimerLogo(); setEntreprise((e) => (e ? { ...e, aUnLogo: false } : e)); } catch (e) { setErreurLogo((e as Error).message); } finally { setLogoEnCours(false); }
  }

  async function soumettre(ev: FormEvent) {
    ev.preventDefault();
    if (!f) return;
    setErreur(null);
    setEnregistre(false);
    setEnCours(true);
    try {
      const e = await majEntreprise(f as unknown as Partial<EntrepriseDetail>);
      setEntreprise(e);
      setF(versFormulaire(e));
      setEnregistre(true);
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  // Partie 5 du manuel : réserver toute la largeur aux informations longues dès le format moyen.
  const ligne = (k: keyof Formulaire, libelle: string, props: Record<string, unknown> = {}, large = false) => (
    <label className={`text-sm text-tk-muted ${large ? 'md:col-span-2' : ''}`}>{libelle}
      <input className={`${champ} mt-1`} value={String(f![k])} onChange={(e) => { setEnregistre(false); setF({ ...f!, [k]: e.target.value }); }} {...props} />
    </label>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageBanner titre="Mon entreprise" description="Ces informations alimentent le papier en-tête et la signature de la lettre de soumission"
        icone={<Building2 className="h-5 w-5" />} />
      {/* Assistant de la fiche et Lot 4 · équipe et circuit de validation */}
      <div className="flex flex-wrap gap-4">
        <a href="/bienvenue" className="text-sm font-semibold text-tk-accent hover:underline">Assistant « Fiche de l’entreprise »</a>
        <a href="/parametres/validation" className="text-sm font-semibold text-tk-accent hover:underline">Équipe et circuit de validation</a>
      </div>

      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} />}
      {!f && erreurChargement == null && <p className="flex items-center gap-2 text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}

      {f && entreprise && (
        <form onSubmit={soumettre} className="space-y-6">
          <fieldset className="grid w-full grid-cols-1 gap-6 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-2">
            <legend className="px-1 font-semibold">Papier en-tête</legend>
            {ligne('raisonSociale', 'Raison sociale', { required: true }, true)}
            {ligne('adresse', 'Adresse', { placeholder: '01 BP 1234 Ouagadougou 01', maxLength: 255 }, true)}
            {ligne('telephone', 'Téléphone', { placeholder: '+226 25 00 00 00', maxLength: 50 })}
            {ligne('email', 'Email', { type: 'email', placeholder: 'contact@entreprise.bf', maxLength: 100 })}
            {/* Partie 5 · IFU modifiable ; un IFU déjà attribué à une autre entreprise est refusé par le serveur */}
            <label className="text-sm text-tk-muted">IFU
              <input required maxLength={50} className={`${champ} mt-1`} value={f.ifu} onChange={(e) => { setEnregistre(false); setF({ ...f, ifu: e.target.value }); }} />
              {/* Inscription simplifiée : IFU pas encore renseigné */}
              {!entreprise?.ifu && <span className="mt-1 block text-xs text-orange-700 dark:text-orange-300">Saisissez votre IFU ici. Il est obligatoire pour générer la lettre de soumission.</span>}
            </label>
            {ligne('rccm', 'RCCM', { maxLength: 50 })}
          </fieldset>

          <fieldset className="grid w-full grid-cols-1 gap-6 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-2">
            <legend className="px-1 font-semibold">Caution et signature</legend>
            {ligne('banqueCaution', 'Banque ou compagnie d’assurance de la caution', { placeholder: 'Coris Bank International', maxLength: 100 }, true)}
            {ligne('qualiteSignataire', 'Qualité du signataire', { placeholder: 'Directeur Général', maxLength: 100 })}
            <label className="text-sm text-tk-muted">Régime d’imposition
              <select className={`${champ} mt-1`} value={f.regimeImposition} onChange={(e) => setF({ ...f, regimeImposition: e.target.value })}>
                <option value="RNI">RNI (TVA 18 %)</option>
                <option value="CSI">CSI (sans TVA)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-tk-muted md:col-span-2">
              <input type="checkbox" checked={f.statutJeunePme} onChange={(e) => setF({ ...f, statutJeunePme: e.target.checked })} /> Jeune PME
            </label>
            <p className="text-xs text-tk-muted md:col-span-2">Le nom du signataire est celui du compte connecté. Un champ vide apparaît « · » dans la lettre.</p>
          </fieldset>

          {/* Partie 5 · Logo : en-tête de la lettre de soumission et page de garde */}
          <section className="flex w-full flex-col gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:flex-row sm:items-center">
            <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-tk-border bg-white">
              {apercuLogo ? <img src={apercuLogo} alt="Logo de l’entreprise" className="max-h-full max-w-full object-contain" />
                : <span className="text-xs text-slate-500">Aucun logo</span>}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-semibold">Logo</p>
              <p className="text-sm text-tk-muted">PNG ou JPG, 1 Mo maximum. Il apparaît en haut de la lettre de soumission et sur la page de garde.</p>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel hover:text-tk-accent">
                  {logoEnCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {entreprise.aUnLogo ? 'Remplacer le logo' : 'Importer un logo'}
                  <input type="file" accept="image/png,image/jpeg" className="hidden" disabled={logoEnCours} onChange={(e) => { void choisirLogo(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {entreprise.aUnLogo && (
                  <button type="button" onClick={retirerLogo} disabled={logoEnCours} className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel hover:text-red-500">
                    <Trash2 className="h-4 w-4" /> Retirer
                  </button>
                )}
              </div>
              {erreurLogo && <p className="text-sm text-red-600 dark:text-red-300">{erreurLogo}</p>}
            </div>
          </section>

          {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={enCours}
              className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
              {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer
            </button>
            {enregistre && <span className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Enregistré</span>}
          </div>
        </form>
      )}
      {/* Partie 4 · En-tête personnalisé des documents */}
      {f && <EnteteEntreprise />}
      {/* Étape 3 · Renseignements des formulaires, signataire, comptes bancaires */}
      {f && <RenseignementsSociete />}
      {/* Partie 8 et 10 · Références et matériel de l'entreprise */}
      {f && <LiensReferences />}
    </div>
  );
}
