// Partie 5 du manuel · Lettre de soumission d'un marché : formulaire pré-rempli (entreprise + marché),
// saisie des seuls champs propres à la lettre, aperçu mis à jour à chaque frappe, PDF identique à l'aperçu.
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileDown, FileSignature, Loader2, Pencil } from 'lucide-react';
import type { EntrepriseDetail } from '@domain/entities';
import { construireLettrePartie5, preparerLettrePartie5 } from '@domain/utils/lettrePartie5';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { uneLigne } from '@domain/utils/texte';
import { LettreConformeDao } from '@frontend/features/lettres/LettreConformeDao';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Aide, Explication } from '@frontend/components/Aide';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { useAuth } from '@frontend/contexts/AuthContext';
import { getEntreprise } from '@frontend/features/parametres/entreprise.api';
import { getMarche, telechargerLettreSoumission, type DetailMarche } from '@frontend/features/marches/marches.api';
import { ApercuLettre } from '@frontend/features/lettres/ApercuLettre';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const fcfa = (n: number) => `${formaterMontant(n)} F CFA`;

/** Valeurs saisies par l'utilisateur : le reste vient de la fiche entreprise et du marché. */
export interface SaisieLettre { validiteJours: 90 | 120; signataireNom: string; qualiteSignataire: string; lieu: string; financementExterieur: boolean }

type Props = { donneesInitiales?: { detail: DetailMarche; entreprise: EntrepriseDetail } };

export function LettreMarchePage({ donneesInitiales }: Props) {
  const id = Number(useParams().id);
  const { user } = useAuth();
  const [detail, setDetail] = useState<DetailMarche | null>(donneesInitiales?.detail ?? null);
  const [entreprise, setEntreprise] = useState<EntrepriseDetail | null>(donneesInitiales?.entreprise ?? null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [s, setS] = useState<SaisieLettre>({
    validiteJours: 90, signataireNom: user?.nom ?? '', qualiteSignataire: donneesInitiales?.entreprise.qualiteSignataire ?? '',
    lieu: 'Ouagadougou', financementExterieur: false,
  });
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  // Chargement du marché et de la fiche entreprise ; la qualité du signataire est reprise de la fiche
  useEffect(() => {
    if (donneesInitiales) return;
    Promise.all([getMarche(id), getEntreprise()])
      .then(([d, e]) => { setDetail(d); setEntreprise(e); setS((x) => ({ ...x, qualiteSignataire: x.qualiteSignataire || e.qualiteSignataire || '' })); })
      .catch(setErreurChargement);
  }, [id, donneesInitiales]);

  // Aperçu : même préparation et même texte que le PDF du serveur, recalculés à chaque saisie
  const preparees = useMemo(() => (detail && entreprise
    ? preparerLettrePartie5(entreprise, detail.marche, detail.lignes.map((l) => l.totalHT), {
      validiteJours: s.validiteJours, lieu: s.lieu, estFinancementExterieur: s.financementExterieur,
      signataireNom: s.signataireNom, qualiteSignataire: s.qualiteSignataire,
    }, user?.nom ?? null)
    : null), [detail, entreprise, s, user?.nom]);
  const lettre = useMemo(() => (preparees ? construireLettrePartie5(preparees) : null), [preparees]);

  async function telecharger() {
    if (!detail) return;
    setErreur(null); setSucces(null); setEnCours(true);
    try {
      await telechargerLettreSoumission(id, detail.marche.numeroDao, {
        validiteJours: s.validiteJours, lieu: s.lieu, estFinancementExterieur: s.financementExterieur,
        signataireNom: s.signataireNom, qualiteSignataire: s.qualiteSignataire,
      });
      setSucces('Lettre téléchargée et ajoutée à la liste des lettres générées.');
    } catch (e) { setErreur((e as Error).message); }
    finally { setEnCours(false); }
  }

  const maj = <K extends keyof SaisieLettre>(k: K, v: SaisieLettre[K]) => setS((x) => ({ ...x, [k]: v }));
  const m = detail?.marche;
  const lecture = (libelle: string, valeur: string | number | null | undefined) => (
    <div className="flex justify-between gap-3 py-1 text-sm"><dt className="shrink-0 text-tk-muted">{libelle}</dt>
      <dd className="min-w-0 truncate text-right" title={String(valeur ?? '')}>{valeur === null || valeur === undefined || valeur === '' ? <span className="text-orange-600 dark:text-orange-300">à compléter</span> : valeur}</dd></div>
  );

  return (
    <div className="max-w-7xl space-y-6">
      <PageBanner titre="Lettre de soumission" description={m ? `${uneLigne(m.numeroDao)} · ${uneLigne(m.objetMarche)}` : 'Partie 5 du manuel'}
        icone={<FileSignature className="h-5 w-5" />} />
      <Explication>
        Les informations de l’entreprise et du marché sont reprises automatiquement. Saisissez seulement la validité de
        l’offre, le signataire et la ville : l’aperçu à droite se met à jour à chaque frappe et le PDF lui sera identique.
      </Explication>
      {/* Lettre conforme au modèle du DAO (champs entre crochets) : prioritaire sur la lettre standard ci-dessous */}
      {detail && <LettreConformeDao marcheId={id} numeroDao={detail.marche.numeroDao} />}
      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} />}
      {!detail && erreurChargement == null && <p className="flex items-center gap-2 text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}

      {detail && entreprise && m && preparees && lettre && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,26rem)_1fr]">
          {/* Formulaire */}
          <div className="space-y-4">
            <section className="rounded-xl border border-tk-border bg-tk-card p-4">
              <div className="mb-1 flex items-center justify-between"><p className="font-semibold">Entreprise</p>
                <Link to="/parametres/entreprise" className="inline-flex items-center gap-1 text-xs text-tk-accent hover:underline"><Pencil className="h-3 w-3" /> Modifier</Link></div>
              <dl className="divide-y divide-tk-border">
                {lecture('Nom', entreprise.raisonSociale)}{lecture('Adresse', entreprise.adresse)}{lecture('Téléphone', entreprise.telephone)}
                {lecture('Email', entreprise.email)}{lecture('IFU', entreprise.ifu)}{lecture('Banque de la caution', entreprise.banqueCaution)}
              </dl>
            </section>
            <section className="rounded-xl border border-tk-border bg-tk-card p-4">
              <div className="mb-1 flex items-center justify-between"><p className="font-semibold">Marché</p>
                <Link to={`/marches/${id}`} className="inline-flex items-center gap-1 text-xs text-tk-accent hover:underline"><Pencil className="h-3 w-3" /> Voir le marché</Link></div>
              <dl className="divide-y divide-tk-border">
                {lecture('N° DAO', uneLigne(m.numeroDao))}{lecture('Autorité', uneLigne(m.autoriteContractante))}{lecture('Objet', uneLigne(m.objetMarche))}
                {lecture('Date limite', m.dateLimiteDepot ? new Date(m.dateLimiteDepot).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : 'Non renseignée')}
                {lecture('Caution', fcfa(m.montantCautionExige))}{lecture('Total HT', fcfa(preparees.totalHT))}{lecture('Total TTC', fcfa(preparees.totalTTC))}
              </dl>
            </section>
            <section className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-4 sm:grid-cols-2">
              <p className="font-semibold sm:col-span-2">À saisir</p>
              <label className="text-sm text-tk-muted">Validité de l’offre<Aide texte="Durée pendant laquelle votre offre vous engage, à compter de la date limite de dépôt. Reprenez celle exigée par les DPAO." />
                <select className={`${champ} mt-1`} value={s.validiteJours} onChange={(e) => maj('validiteJours', Number(e.target.value) as 90 | 120)}>
                  <option value={90}>90 jours</option><option value={120}>120 jours</option>
                </select>
              </label>
              <label className="text-sm text-tk-muted">Ville de signature
                <input className={`${champ} mt-1`} maxLength={80} value={s.lieu} onChange={(e) => maj('lieu', e.target.value)} />
              </label>
              <label className="text-sm text-tk-muted">Nom du signataire
                <input className={`${champ} mt-1`} maxLength={100} value={s.signataireNom} onChange={(e) => maj('signataireNom', e.target.value)} />
              </label>
              <label className="text-sm text-tk-muted">Qualité du signataire<Aide texte="Fonction du signataire, par exemple Directeur Général. Reprise de la fiche entreprise, modifiable ici pour cette lettre." />
                <input className={`${champ} mt-1`} maxLength={100} value={s.qualiteSignataire} onChange={(e) => maj('qualiteSignataire', e.target.value)} placeholder="ex : Directeur Général" />
              </label>
              <label className="flex items-center gap-2 text-sm text-tk-muted sm:col-span-2">
                <input type="checkbox" checked={s.financementExterieur} onChange={(e) => maj('financementExterieur', e.target.checked)} /> Financement extérieur (sans TVA)
              </label>
              <div className="sm:col-span-2">
                <button type="button" onClick={telecharger} disabled={enCours || detail.lignes.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:cursor-not-allowed disabled:opacity-60">
                  {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Télécharger la Lettre de Soumission
                </button>
                {detail.lignes.length === 0 && <p className="mt-2 text-sm text-orange-600 dark:text-orange-300">Ajoutez au moins une ligne à l’offre du marché avant de générer la lettre.</p>}
                {erreur && <p className="mt-2 text-sm text-red-600 dark:text-red-300">{erreur}</p>}
                {succes && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">{succes}</p>}
              </div>
            </section>
          </div>

          {/* Aperçu en temps réel */}
          <div className="xl:sticky xl:top-4">
            <p className="mb-2 text-sm font-semibold text-tk-muted">Aperçu</p>
            <ApercuLettre lettre={lettre} />
          </div>
        </div>
      )}
    </div>
  );
}
