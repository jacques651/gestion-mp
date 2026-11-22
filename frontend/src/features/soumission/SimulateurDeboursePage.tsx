// Partie 6.3 du manuel · Simulateur de déboursé sec : calcul en temps réel du prix de vente
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calculator, ArrowRight, AlertTriangle, BookOpen, Percent, Loader2 } from 'lucide-react';
import type { MarcheVue } from '@domain/entities';
import { calculerPrixVente, margeHorsFourchette, MESSAGE_MARGE_HORS_FOURCHETTE, validerDebourse, type EntreeDebourse } from '@domain/rules/debourse.rules';
import { MANUEL_6_3 } from '@domain/utils/textesManuel';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Aide, Explication } from '@frontend/components/Aide';
import { appliquerRabaisMarche, getMarches } from '@frontend/features/marches/marches.api';
import { court, uneLigne } from '@domain/utils/texte';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const fcfa = (n: number) => `${formaterMontant(n)} FCFA`;
const nombre = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(/\s/g, '').replace(',', '.')));

export function SimulateurDeboursePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [s, setS] = useState({ materiaux: '', mainOeuvre: '', materiel: '', fraisGenerauxPct: '15', margePct: '10', rabaisPct: '0' });
  const [rabaisEnCours, setRabaisEnCours] = useState(false);
  const [messageRabais, setMessageRabais] = useState<string | null>(null);
  const [regime, setRegime] = useState<'RNI' | 'CSI'>('RNI');
  const [financementExterieur, setFinancementExterieur] = useState(false);
  const [marches, setMarches] = useState<MarcheVue[]>([]);
  const [marcheId, setMarcheId] = useState(params.get('marche') ?? '');

  useEffect(() => { getMarches().then(setMarches).catch(() => setMarches([])); }, []);

  // Calcul local, à chaque frappe : même règle que le serveur (@domain/rules/debourse.rules)
  const entree: EntreeDebourse = {
    materiaux: nombre(s.materiaux), mainOeuvre: nombre(s.mainOeuvre), materiel: nombre(s.materiel),
    fraisGenerauxPct: nombre(s.fraisGenerauxPct), margePct: nombre(s.margePct), regimeImposition: regime, financementExterieur,
    rabaisPct: nombre(s.rabaisPct),
  };
  const rabais = nombre(s.rabaisPct);
  // Partie 6.3 du manuel · bénéfice « généralement entre 5% et 15% »
  const alerteMarge = s.margePct.trim() !== '' && Number.isFinite(entree.margePct) && margeHorsFourchette(entree.margePct);

  // Partie 6.3 du manuel · rabais appliqué de manière uniforme sur l'ensemble du DQE du marché choisi
  async function appliquerRabaisAuMarche() {
    const m = marches.find((x) => String(x.id) === marcheId);
    if (!m || !(rabais > 0)) return;
    if (!window.confirm(`Appliquer un rabais de ${rabais} % sur TOUTES les lignes du marché ${uneLigne(m.numeroDao)} ? Chaque prix unitaire sera réduit du même pourcentage.`)) return;
    setMessageRabais(null);
    setRabaisEnCours(true);
    try {
      const lignes = await appliquerRabaisMarche(m.id, rabais);
      setMessageRabais(`Rabais de ${rabais} % appliqué uniformément sur ${lignes.length} ligne(s) du marché ${uneLigne(m.numeroDao)}.`);
    } catch (e) {
      setMessageRabais((e as Error).message);
    } finally {
      setRabaisEnCours(false);
    }
  }
  const erreurs = validerDebourse(entree);
  const r = useMemo(() => (erreurs.length ? null : calculerPrixVente(entree)), [JSON.stringify(entree)]); // eslint-disable-line react-hooks/exhaustive-deps

  const maj = (k: keyof typeof s) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });
  const ligne = (libelle: string, valeur: number, fort = false, accent = false) => (
    <div className={`flex items-center justify-between py-2 ${fort ? 'text-base font-bold' : 'text-sm'} ${accent ? 'text-tk-accent' : ''}`}>
      <span className={fort ? '' : 'text-tk-muted'}>{libelle}</span><span>{fcfa(valeur)}</span>
    </div>
  );

  return (
    <div className="max-w-5xl space-y-6">
      <PageBanner titre="Simulateur de déboursé sec" description="Du coût direct d’une unité à son prix de vente HT et TTC (Partie 6.3)"
        icone={<Calculator className="h-5 w-5" />} />

      {/* Partie 6.3 du manuel · Ce que calcule le simulateur */}
      <Explication>
        Le déboursé sec est le coût direct de votre prestation (matériaux + main-d’œuvre + matériel).
        Le simulateur ajoute les frais généraux et votre marge pour calculer le prix de vente.
      </Explication>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Saisie */}
        <section className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:grid-cols-2">
          <p className="font-semibold sm:col-span-2">Coûts directs pour UNE unité (FCFA)</p>
          <label className="text-sm text-tk-muted">Matériaux<Aide texte="Coût d’achat des fournitures pour UNE unité : produits, matières, transport jusqu’au chantier ou au lieu de livraison." /><input inputMode="decimal" className={`${champ} mt-1`} value={s.materiaux} onChange={maj('materiaux')} placeholder="0" /></label>
          <label className="text-sm text-tk-muted">Main-d’œuvre<Aide texte="Salaires et charges du personnel nécessaire pour réaliser UNE unité (temps passé × coût horaire)." /><input inputMode="decimal" className={`${champ} mt-1`} value={s.mainOeuvre} onChange={maj('mainOeuvre')} placeholder="0" /></label>
          <label className="text-sm text-tk-muted">Matériel<Aide texte="Part d’utilisation des engins, outils et véhicules pour UNE unité : location, carburant, amortissement." /><input inputMode="decimal" className={`${champ} mt-1`} value={s.materiel} onChange={maj('materiel')} placeholder="0" /></label>
          <div />
          <label className="text-sm text-tk-muted">Frais généraux (%)<Aide texte="Coûts de fonctionnement de l’entreprise (loyer, administration, assurances) répartis sur les prix, en pourcentage du déboursé sec." /><input inputMode="decimal" className={`${champ} mt-1`} value={s.fraisGenerauxPct} onChange={maj('fraisGenerauxPct')} /></label>
          <label className="text-sm text-tk-muted">Marge (bénéfice, %)<Aide texte="Votre bénéfice, en pourcentage du prix de revient. Le manuel recommande généralement entre 5 % et 15 %." /><input inputMode="decimal" className={`${champ} mt-1 ${alerteMarge ? 'border-orange-500' : ''}`} value={s.margePct} onChange={maj('margePct')} /></label>
          {alerteMarge && (
            <p role="alert" className="flex items-start gap-2 rounded-lg border border-orange-500/40 bg-orange-500/10 p-2.5 text-sm text-orange-700 dark:text-orange-300 sm:col-span-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {MESSAGE_MARGE_HORS_FOURCHETTE}
            </p>
          )}
          <label className="text-sm text-tk-muted">Rabais global (%)<Aide texte="Réduction consentie sur le prix HT. Appliquée à tout le marché, elle doit être identique sur toutes les lignes." /><input inputMode="decimal" className={`${champ} mt-1`} value={s.rabaisPct} onChange={maj('rabaisPct')} /></label>
          <div />
          {rabais > 0 && (
            <p className="flex items-start gap-2 rounded-lg border border-orange-500/40 bg-orange-500/10 p-2.5 text-sm text-orange-700 dark:text-orange-300 sm:col-span-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span><strong>{MANUEL_6_3.regleOr.titre} :</strong> {MANUEL_6_3.regleOr.texte}</span>
            </p>
          )}
          <label className="text-sm text-tk-muted">Régime d’imposition<Aide texte="RNI : TVA de 18 % ajoutée au prix HT. CSI : pas de TVA facturée." />
            <select className={`${champ} mt-1`} value={regime} onChange={(e) => setRegime(e.target.value as 'RNI' | 'CSI')}>
              <option value="RNI">RNI (TVA 18 %)</option><option value="CSI">CSI (sans TVA)</option>
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-tk-muted">
            <input type="checkbox" checked={financementExterieur} onChange={(e) => setFinancementExterieur(e.target.checked)} /> Financement extérieur
            <Aide texte="Marché financé par un bailleur extérieur (exonération de TVA) : cochez pour calculer le prix TTC sans TVA." />
          </label>
        </section>

        {/* Résultat */}
        <section className="rounded-xl border border-tk-border bg-tk-card bg-tk-halo p-5">
          <p className="mb-2 font-semibold">Résultat</p>
          {erreurs.length > 0 ? (
            <p className="text-sm text-red-600 dark:text-red-300">Vérifiez la saisie : {erreurs.join(', ')}.</p>
          ) : r && (
            <div className="divide-y divide-tk-border">
              {ligne('Déboursé sec (matériaux + main-d’œuvre + matériel)', r.debourseSec, true)}
              {ligne(`Frais généraux (${s.fraisGenerauxPct || 0} % du DS)`, r.fraisGeneraux)}
              {ligne('Prix de revient', r.prixRevient, true)}
              {ligne(`Marge (${s.margePct || 0} % du prix de revient)`, r.marge)}
              {r.rabais > 0 && ligne('Prix HT avant rabais', r.prixVenteHTAvantRabais)}
              {r.rabais > 0 && ligne(`Rabais global (${s.rabaisPct} %)`, -r.rabais)}
              {ligne('Prix de vente HT', r.prixVenteHT, true, true)}
              {ligne(regime === 'CSI' || financementExterieur ? 'TVA (non applicable)' : 'TVA (18 %)', r.tva)}
              {ligne('Prix de vente TTC', r.prixVenteTTC, true)}
              <p className="pt-2 text-xs text-tk-muted">Coefficient de vente (HT / DS) : {r.coefficientVente.toLocaleString('fr-FR')}</p>
              {/* Partie 6.3 du manuel · récapitulatif de la formule */}
              <p className="mt-3 rounded-lg border border-tk-border bg-tk-panel p-3 text-sm font-semibold">
                Déboursé Sec + FG + Marge{r.rabais > 0 ? ' − Rabais' : ''} = Prix HT · TVA {regime === 'CSI' || financementExterieur ? '0% (non applicable)' : '18%'} · Prix TTC
                <span className="mt-1 block font-normal text-tk-muted">
                  {formaterMontant(r.debourseSec)} + {formaterMontant(r.fraisGeneraux)} + {formaterMontant(r.marge)}{r.rabais > 0 ? ` − ${formaterMontant(r.rabais)}` : ''} = {fcfa(r.prixVenteHT)} · TVA {fcfa(r.tva)} · {fcfa(r.prixVenteTTC)}
                </span>
              </p>
            </div>
          )}

          {/* Report du prix HT dans la ligne d'offre d'un marché */}
          <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-tk-border pt-4">
            <label className="min-w-56 flex-1 text-sm text-tk-muted">Marché en cours
              <select className={`${champ} mt-1`} value={marcheId} onChange={(e) => setMarcheId(e.target.value)}>
                <option value="">Choisir un marché…</option>
                {marches.map((m) => <option key={m.id} value={m.id} title={uneLigne(m.objetMarche)}>{uneLigne(m.numeroDao)} · {court(uneLigne(m.objetMarche), 80)}</option>)}
              </select>
            </label>
            <button type="button" disabled={!r || !marcheId || r.prixVenteHT <= 0}
              onClick={() => navigate(`/marches/${marcheId}?prix=${r!.prixVenteHT}`)}
              className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:cursor-not-allowed disabled:opacity-60">
              Utiliser ce prix <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs text-tk-muted">Le prix unitaire HT est reporté dans le formulaire « Ajouter une ligne » du marché, où il est contrôlé par la mercuriale.</p>
          {rabais > 0 && (
            <div className="mt-3">
              <button type="button" disabled={!marcheId || rabaisEnCours} onClick={appliquerRabaisAuMarche}
                className="inline-flex items-center gap-2 rounded-lg border border-orange-500/60 px-4 py-2 text-sm font-semibold text-orange-700 hover:bg-orange-500/10 disabled:cursor-not-allowed disabled:opacity-60 dark:text-orange-300">
                {rabaisEnCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Percent className="h-4 w-4" />} Appliquer le rabais de {rabais} % à toutes les lignes du marché
              </button>
              {messageRabais && <p className="mt-2 text-sm text-tk-muted">{messageRabais}</p>}
            </div>
          )}
        </section>
      </div>

      {/* Partie 6.3 du manuel · textes de référence, mot pour mot */}
      <section className="rounded-xl border border-tk-border bg-tk-card p-5">
        <p className="mb-3 flex items-center gap-2 font-semibold"><BookOpen className="h-4 w-4 text-tk-accent" /> Partie 6.3 du manuel</p>
        <dl className="space-y-2 text-sm">
          {[MANUEL_6_3.benefice, MANUEL_6_3.tva, MANUEL_6_3.regleOr].map((t) => (
            <div key={t.titre}><dt className="inline font-semibold">{t.titre} : </dt><dd className="inline text-tk-muted">{t.texte}</dd></div>
          ))}
        </dl>
      </section>
    </div>
  );
}
