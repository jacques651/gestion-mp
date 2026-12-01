// Fiche entreprise · toutes les informations de l'entreprise en 7 étapes (remplace « Mon entreprise ») :
// identité, coordonnées, direction et signature, banque, domaines d'activité, logo et en-tête, références.
// Proposé à l'ouverture de la plateforme tant que la fiche est incomplète ; on peut le reprendre plus tard.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, CircleDot, History, ImagePlus, Landmark, Loader2, MapPin, PenTool, Tags } from 'lucide-react';
import type { EntrepriseDetail, MarcheSimilaire } from '@domain/entities';
import { ETAPES_FICHE, completudeFiche, type ChampFiche } from '@domain/rules/fiche-entreprise.rules';
import { DOMAINES, grouperParDomaine } from '@domain/rules/domaines.rules';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { getEntreprise, majEntreprise } from '@frontend/features/parametres/entreprise.api';
import { listerSimilaires } from '@frontend/features/references/references.api';
import { IdentiteVisuelle } from '@frontend/features/parametres/IdentiteVisuelle';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const ICONES = [Building2, MapPin, PenTool, Landmark, Tags, ImagePlus, History];
/** Clé de session : « compléter plus tard » (l'assistant n'est plus proposé jusqu'à la prochaine connexion). */
export const CLE_PLUS_TARD = 'gmp-fiche-plus-tard';
/** Étape « Logo, en-tête et fiscalité », puis « Références » */
export const ETAPE_VISUEL = ETAPES_FICHE.length;
export const ETAPE_REFERENCES = ETAPES_FICHE.length + 1;

/** Domaines cochés ↔ texte enregistré (« Énergie solaire, Groupes électrogènes, … ») */
const lireDomaines = (t: string | null | undefined) => (t ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export function FicheEntreprisePage() {
  const navigate = useNavigate();
  const [e, setE] = useState<EntrepriseDetail | null>(null);
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [etape, setEtape] = useState(0);
  const [refs, setRefs] = useState<MarcheSimilaire[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    getEntreprise().then((x) => {
      setE(x);
      setValeurs(Object.fromEntries(ETAPES_FICHE.flatMap((s) => s.champs).map((c) => [c.cle, x[c.cle] === null || x[c.cle] === undefined ? '' : String(x[c.cle])])));
      // Reprise à la première étape incomplète
      const i = ETAPES_FICHE.findIndex((s) => s.champs.some((c) => c.requis && !String(x[c.cle] ?? '').trim()));
      setEtape(i < 0 ? ETAPE_REFERENCES : i);
    }).catch((err) => setErreur((err as Error).message));
    listerSimilaires().then(setRefs).catch(() => setRefs([]));
  }, []);

  const fiche = completudeFiche(e ? { ...e, ...valeurs, anneeEnregistrement: valeurs.anneeEnregistrement ? Number(valeurs.anneeEnregistrement) : null } : null);

  async function enregistrer(suivante: number) {
    if (etape >= ETAPE_VISUEL) { setEtape(suivante); return; }
    setErreur(null);
    const s = ETAPES_FICHE[etape];
    const d: Record<string, unknown> = {};
    for (const c of s.champs) {
      const v = valeurs[c.cle] ?? '';
      d[c.cle] = c.cle === 'anneeEnregistrement' ? (v.trim() ? Number(v) : null) : v;
    }
    // Raison sociale et IFU ne peuvent pas être vidés
    if (!String(d.raisonSociale ?? 'x').trim()) delete d.raisonSociale;
    if (d.ifu !== undefined && !String(d.ifu).trim()) delete d.ifu;
    setEnCours(true);
    try { setE(await majEntreprise(d as Partial<EntrepriseDetail>)); setEtape(suivante); } catch (err) { setErreur((err as Error).message); } finally { setEnCours(false); }
  }

  const plusTard = () => { try { sessionStorage.setItem(CLE_PLUS_TARD, '1'); } catch { /* stockage indisponible */ } navigate('/dashboard'); };
  const domaines = lireDomaines(valeurs.domainesActivite);
  const basculerDomaine = (libelle: string) => setValeurs((v) => ({ ...v, domainesActivite: (domaines.includes(libelle) ? domaines.filter((x) => x !== libelle) : [...domaines, libelle]).join(', ') }));
  const etapes = [...ETAPES_FICHE.map((s) => ({ titre: s.titre, faite: s.champs.every((c) => !c.requis || String(valeurs[c.cle] ?? '').trim()) })),
    { titre: 'Logo et en-tête', faite: !!e?.aUnLogo }, { titre: 'Références', faite: refs.length > 0 }];

  return (
    <div className="mx-auto w-full space-y-6">
      <PageBanner titre="Fiche de l’entreprise" description="Renseignez une fois toutes les informations de l’entreprise : elles remplissent automatiquement vos dossiers, formulaires et en-têtes."
        icone={<Building2 className="h-5 w-5" />} />
      {/* Lot 4 · équipe et circuit de validation */}
      <Link to="/parametres/validation" className="inline-block text-sm font-semibold text-tk-accent hover:underline">Équipe, validation et signature</Link>

      {/* Progression */}
      <div className="rounded-xl border border-tk-border bg-tk-card p-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-semibold">Fiche complète à {fiche.pourcentage} %</span>
          {!fiche.complete && <span className="text-tk-muted">{fiche.manquants.length} information{fiche.manquants.length > 1 ? 's' : ''} obligatoire{fiche.manquants.length > 1 ? 's' : ''} à saisir</span>}
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-tk-panel"><div className="h-full rounded-full bg-tk-accent transition-all" style={{ width: `${fiche.pourcentage}%` }} /></div>
        <ol className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
          {etapes.map((s, i) => {
            const Icone = ICONES[i];
            return (
              <li key={s.titre}>
                <button type="button" onClick={() => void enregistrer(i)}
                  className={`flex w-full items-center gap-2 rounded-lg border p-2.5 text-left text-sm ${i === etape ? 'border-tk-accent bg-[color-mix(in_srgb,var(--tk-accent)_12%,transparent)] font-semibold' : 'border-tk-border hover:border-tk-accent'}`}>
                  <Icone className="h-4 w-4 shrink-0 text-tk-accent" />
                  <span className="flex-1">{i + 1}. {s.titre}</span>
                  {s.faite ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <CircleDot className="h-4 w-4 text-orange-500" />}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {!e ? <p className="text-sm text-tk-muted">{erreur ?? 'Chargement…'}</p> : (
        <div className="rounded-xl border border-tk-border bg-tk-card p-5">
          {etape === ETAPE_VISUEL ? (
            <>
              <h2 className="text-lg font-semibold">{ETAPE_VISUEL + 1}. Logo, en-tête, fiscalité et textes types</h2>
              <p className="mb-4 text-sm text-tk-muted">Le logo et l’en-tête habillent tous vos documents ; le régime d’imposition décide du calcul HT/TTC ; les textes types sont repris dans chaque offre technique.</p>
              <IdentiteVisuelle entreprise={e} onChange={setE} />
            </>
          ) : etape < ETAPE_REFERENCES ? (() => {
            const s = ETAPES_FICHE[etape];
            return (
              <>
                <h2 className="text-lg font-semibold">{etape + 1}. {s.titre}</h2>
                <p className="mb-4 text-sm text-tk-muted">{s.aide}</p>
                {s.code === 'ACTIVITE' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {DOMAINES.map((x) => (
                        <button key={x.code} type="button" aria-pressed={domaines.includes(x.libelle)} onClick={() => basculerDomaine(x.libelle)}
                          className={`rounded-full border px-3 py-1.5 text-sm ${domaines.includes(x.libelle) ? 'border-tk-accent bg-tk-accent font-semibold text-white' : 'border-tk-border hover:border-tk-accent'}`}>
                          {x.libelle}
                        </button>
                      ))}
                    </div>
                    <label className="block text-sm text-tk-muted">Autres domaines (séparés par des virgules)
                      <input className={`${champ} mt-1`} maxLength={400} value={domaines.filter((d) => !DOMAINES.some((x) => x.libelle === d)).join(', ')}
                        onChange={(ev) => setValeurs((v) => ({ ...v, domainesActivite: [...domaines.filter((d) => DOMAINES.some((x) => x.libelle === d)), ...lireDomaines(ev.target.value)].join(', ') }))} />
                    </label>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {s.champs.map((c) => (
                      <label key={c.cle} className="text-sm text-tk-muted">
                        {c.libelle}{c.requis && <span className="text-red-500"> *</span>}
                        {c.cle === 'promoteurSexe' ? (
                          <select className={`${champ} mt-1`} value={valeurs[c.cle] ?? ''} onChange={(ev) => setValeurs((v) => ({ ...v, promoteurSexe: ev.target.value }))}>
                            <option value="">·</option><option value="Masculin">Masculin</option><option value="Féminin">Féminin</option>
                          </select>
                        ) : <input className={`${champ} mt-1`} value={valeurs[c.cle] ?? ''} placeholder={c.aide}
                          type={c.cle === 'anneeEnregistrement' ? 'number' : c.cle === 'email' ? 'email' : 'text'}
                          onChange={(ev) => setValeurs((v) => ({ ...v, [c.cle as ChampFiche]: ev.target.value }))} />}
                        {/* Inscription simplifiée : IFU pas encore renseigné */}
                        {c.cle === 'ifu' && !e.ifu && <span className="mt-1 block text-xs text-orange-700 dark:text-orange-300">Saisissez votre IFU ici. Il est obligatoire pour générer la lettre de soumission.</span>}
                      </label>
                    ))}
                  </div>
                )}
              </>
            );
          })() : (
            <>
              <h2 className="text-lg font-semibold">{ETAPE_REFERENCES + 1}. Références</h2>
              <p className="mb-4 text-sm text-tk-muted">Vos marchés déjà exécutés. Chaque référence est classée automatiquement par domaine dès sa saisie (groupe électrogène, solaire, bâtiment…).</p>
              {refs.length ? (
                <div className="mb-4 flex flex-wrap gap-2">
                  {grouperParDomaine(refs).map((g) => <span key={g.code} className="rounded-full bg-tk-panel px-3 py-1 text-sm"><b>{g.references.length}</b> {g.libelle}</span>)}
                </div>
              ) : <p className="mb-4 text-sm text-orange-600 dark:text-orange-300">Aucune référence saisie pour l’instant.</p>}
              <Link to="/marches-similaires" className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover">
                <History className="h-4 w-4" /> {refs.length ? 'Gérer mes références' : 'Saisir mes références'}
              </Link>
            </>
          )}

          {erreur && <p className="mt-4 text-sm text-red-600 dark:text-red-300">{erreur}</p>}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-tk-border pt-4">
            <button type="button" onClick={plusTard} className="text-sm text-tk-muted underline hover:text-tk-accent">Compléter plus tard</button>
            <div className="flex gap-2">
              {etape > 0 && (
                <button type="button" disabled={enCours} onClick={() => void enregistrer(etape - 1)} className="inline-flex items-center gap-1.5 rounded-lg border border-tk-border px-4 py-2 text-sm hover:bg-tk-panel">
                  <ArrowLeft className="h-4 w-4" /> Précédent
                </button>
              )}
              {etape < ETAPE_REFERENCES ? (
                <button type="button" disabled={enCours} onClick={() => void enregistrer(etape + 1)} className="inline-flex items-center gap-1.5 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
                  {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Enregistrer et continuer <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button type="button" onClick={() => navigate('/dashboard')} className="inline-flex items-center gap-1.5 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover">
                  <CheckCircle2 className="h-4 w-4" /> Terminer
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Une seule vérification par ouverture de la plateforme (session du navigateur). */
let ficheVerifiee = false;

/**
 * À l'ouverture : si la fiche entreprise est incomplète (et non reportée pour cette session), ouvre l'assistant.
 * Renvoie le chemin vers lequel aller, ou null.
 */
export async function verifierFicheAOuverture(chemin: string, lire = getEntreprise): Promise<string | null> {
  if (ficheVerifiee || chemin === '/bienvenue' || chemin === '/parametres/entreprise') return null;
  ficheVerifiee = true;
  try { if (sessionStorage.getItem(CLE_PLUS_TARD)) return null; } catch { /* stockage indisponible */ }
  try { return completudeFiche(await lire()).complete ? null : '/bienvenue'; } catch { return null; }
}

/** Tableau de bord · rappel tant que la fiche est incomplète. */
export function RappelFiche() {
  const [p, setP] = useState<ReturnType<typeof completudeFiche> | null>(null);
  useEffect(() => { getEntreprise().then((e) => setP(completudeFiche(e))).catch(() => setP(null)); }, []);
  if (!p || p.complete) return null;
  return (
    <Link to="/bienvenue" className="flex w-full items-center gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 p-4 hover:border-sky-500">
      <Building2 className="h-6 w-6 shrink-0 text-sky-600 dark:text-sky-300" />
      <span className="flex-1"><span className="block font-semibold">Fiche de l’entreprise complète à {p.pourcentage} %</span>
        <span className="block text-sm text-tk-muted">À compléter : {p.manquants.slice(0, 4).join(', ')}{p.manquants.length > 4 ? '…' : ''}</span></span>
      <ArrowRight className="h-5 w-5 text-tk-muted" />
    </Link>
  );
}
