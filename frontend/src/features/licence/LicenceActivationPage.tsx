// Partie 23.5 — Écran d'activation de la licence (deux panneaux : présentation / formulaire)
import { useState, type FormEvent } from 'react';
import { Landmark, Fingerprint, Copy, Check, KeyRound, ShieldCheck, Loader2 } from 'lucide-react';
import { Ecusson } from '@frontend/components/Brand/Marque';

/** Champ à libellé posé sur la bordure (variante sans icône intégrée). */
function CadreChamp({ libelle, actif, children }: { libelle: string; actif?: boolean; children: React.ReactNode }) {
  return (
    <div className={`relative rounded-xl border bg-tk-panel transition-colors focus-within:border-tk-accent ${actif ? 'border-tk-accent' : 'border-tk-border'}`}>
      <span className="absolute -top-2 left-9 bg-tk-card px-1 text-[11px] font-semibold leading-none text-tk-accent">{libelle}</span>
      {children}
    </div>
  );
}
import { activerLicence, type EtatLicence } from '@frontend/features/licence/licence.api';

const ETAPES = [
  "Communiquez l'empreinte de ce poste à votre fournisseur",
  'Recevez votre clé de licence (GMP1-....)',
  'Collez la clé et cliquez sur « Activer »',
];

export function LicenceActivationPage({ etat, onActivee, onRetour }: {
  etat: EtatLicence;
  onActivee: (e: EtatLicence) => void;
  /** Partie 25 — Lien de retour vers l'application (page /licence ouverte depuis le tableau de bord). */
  onRetour?: () => void;
}) {
  const [cle, setCle] = useState('');
  const [copie, setCopie] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const etapeCourante = cle.trim() ? 2 : 0;

  async function copier() {
    try {
      await navigator.clipboard.writeText(etat.empreinte);
    } catch {
      // Contexte non sécurisé (http sur le réseau local) : repli sur une zone de texte temporaire
      const zone = document.createElement('textarea');
      zone.value = etat.empreinte;
      document.body.appendChild(zone);
      zone.select();
      document.execCommand('copy');
      zone.remove();
    }
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  }

  async function activer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      onActivee(await activerLicence(cle));
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-tk-dark p-4 sm:p-8">
      <div className="grid w-full max-w-[1080px] overflow-hidden rounded-[22px] border border-tk-border shadow-[0_30px_80px_rgba(0,0,0,0.55)] md:grid-cols-2">

        {/* Panneau gauche : identité et étapes */}
        <section className="flex flex-col items-center justify-center gap-6 bg-[linear-gradient(135deg,#0b1513_0%,#0d1d1a_55%,#163634_100%)] px-8 py-12 sm:px-14">
          <Ecusson />
          <div className="text-center">
            <h1 className="text-[26px] font-bold tracking-[0.18em] text-white">GESTION_MP</h1>
            <p className="mt-2 text-[11px] font-semibold tracking-[0.22em] text-[#5eead4]">GESTION DES MARCHÉS PUBLICS</p>
          </div>
          <ol className="w-full max-w-[360px] space-y-2">
            {ETAPES.map((texte, i) => {
              const courant = i === etapeCourante;
              return (
                <li key={i} className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[13.5px] leading-snug transition-colors ${
                  courant ? 'border-[#2b5a52] bg-[#1b3a35]/80 text-white' : 'border-transparent text-[#a7f3d0]/90'}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    courant ? 'bg-[#5eead4] text-[#0b1513]' : 'border border-[#5eead4]/70 text-[#a7f3d0]'}`}>{i + 1}</span>
                  {texte}
                </li>
              );
            })}
          </ol>
        </section>

        {/* Panneau droit : formulaire */}
        <section className="flex flex-col items-center justify-center bg-tk-card px-6 py-12 sm:px-14">
          <div className="flex items-center gap-3">
            <Landmark className="h-7 w-7 text-tk-accent" strokeWidth={1.8} />
            <span className="text-[26px] font-bold tracking-[0.14em] text-white">GESTION_MP</span>
          </div>
          <div className="mt-3 h-1 w-14 rounded-full bg-tk-accent" />

          <h2 className="mt-8 text-xl font-bold text-white">Activer la licence</h2>
          <p className={`mt-1 text-sm ${etat.active ? 'text-emerald-300' : 'text-tk-muted'}`}>{etat.message}</p>

          <form onSubmit={activer} className="mt-7 w-full max-w-[370px] space-y-5">
            {/* Empreinte du poste */}
            <div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <CadreChamp libelle="Empreinte de ce poste">
                    <div className="flex items-center gap-2.5 px-3.5 py-3">
                      <Fingerprint className="h-4 w-4 shrink-0 text-tk-muted" />
                      <span className="select-all font-mono text-[13px] font-semibold tracking-wide text-white">{etat.empreinte}</span>
                    </div>
                  </CadreChamp>
                </div>
                <button type="button" onClick={copier}
                  className="flex items-center gap-2 rounded-xl border border-tk-border bg-[#0f1f1c] px-4 text-sm font-semibold text-white transition-colors hover:border-tk-accent">
                  {copie ? <Check className="h-4 w-4 text-tk-accent" /> : <Copy className="h-4 w-4" />}
                  {copie ? 'Copié' : 'Copier'}
                </button>
              </div>
              <p className="mt-1.5 px-1 text-xs leading-snug text-tk-muted">Identifiant unique de cet ordinateur, à transmettre au fournisseur</p>
            </div>

            {/* Clé de licence */}
            <CadreChamp libelle="Clé de licence *" actif>
              <div className="flex gap-2.5 px-3.5 pt-3">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-tk-muted" />
                <textarea required rows={3} value={cle} onChange={(e) => setCle(e.target.value)} spellCheck={false} autoFocus
                  aria-label="Clé de licence"
                  className="w-full resize-y break-all bg-transparent pb-3 font-mono text-[12.5px] text-white outline-none placeholder:text-tk-muted/50" />
              </div>
            </CadreChamp>

            {erreur && <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{erreur}</p>}

            <button type="submit" disabled={enCours || !cle.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#115e56] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0f766e] disabled:cursor-not-allowed disabled:text-white/70 disabled:hover:bg-[#115e56]">
              {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Activer
            </button>
          </form>

          {onRetour && (
            <button type="button" onClick={onRetour} className="mt-5 text-sm font-semibold text-tk-accent hover:underline">
              Retour au tableau de bord
            </button>
          )}
          <p className="mt-6 text-xs text-tk-muted">GESTION_MP v{__APP_VERSION__}</p>
        </section>
      </div>
    </div>
  );
}
