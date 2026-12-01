// Partie 6 · Bandeau fixe du Détail marché : Total HT, TVA, TTC, écart au prévisionnel et contrôle de l'offre anormalement basse
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Settings2 } from 'lucide-react';
import type { MarcheVue } from '@domain/entities';
import { analyserOab } from '@domain/rules/oab.rules';
import { montantsLettre } from '@domain/utils/lettrePartie5';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { DELAI_COURT_JOURS, dateCourte, dateFin } from '@domain/utils/planning';
import { majParametresMarche } from '@frontend/features/marches/marches.api';

const fcfa = (n: number) => `${formaterMontant(n)} FCFA`;
const nombre = (v: string) => Number(v.replace(/[\s  ]/g, '').replace(',', '.'));
const champ = 'w-full rounded-md border border-tk-border bg-tk-panel px-2 py-1.5 text-sm text-tk-text outline-none focus:border-tk-accent';

interface Props {
  marche: MarcheVue;
  totauxLignesHT: number[];
  regimeImposition: string;
  financementExterieur: boolean;
  onMaj: (m: MarcheVue) => void;
}

export function BandeauPrix({ marche, totauxLignesHT, regimeImposition, financementExterieur, onMaj }: Props) {
  const { totalHT, tva, totalTTC } = montantsLettre(totauxLignesHT, regimeImposition, financementExterieur);
  const [ouvert, setOuvert] = useState(false);
  const [prev, setPrev] = useState('');
  const [bas, setBas] = useState('');
  const [haut, setHaut] = useState('');
  const [moyenneP, setMoyenneP] = useState('');
  const [delai, setDelai] = useState('');
  const [dateDepot, setDateDepot] = useState('');
  const [demarrage, setDemarrage] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    setPrev(marche.montantPrevisionnelHT ? String(marche.montantPrevisionnelHT) : '');
    setBas(String(marche.coefOabBas));
    setHaut(String(marche.coefOabHaut));
    setDelai(marche.delaiExecutionJours ? String(marche.delaiExecutionJours) : '');
    setDateDepot(marche.dateLimiteDepot ? marche.dateLimiteDepot.slice(0, 10) : '');
    setDemarrage(marche.dateDemarrage ?? '');
  }, [marche]);

  // P : moyenne des offres, inconnue avant l'ouverture des plis (on prend notre offre si non saisie)
  const P = moyenneP ? nombre(moyenneP) : null;
  const oab = analyserOab(totalHT, marche.montantPrevisionnelHT, P, marche.coefOabBas, marche.coefOabHaut);
  const couleur = oab.statut === 'CONFORME' ? 'text-emerald-700 dark:text-emerald-300'
    : oab.statut === 'INCONNU' ? 'text-tk-muted' : 'text-red-700 dark:text-red-300';
  const Icone = oab.statut === 'CONFORME' ? CheckCircle2 : oab.statut === 'INCONNU' ? HelpCircle : AlertTriangle;

  async function enregistrer(d: Parameters<typeof majParametresMarche>[1]) {
    setErreur(null);
    try { onMaj(await majParametresMarche(marche.id, d)); } catch (e) { setErreur((e as Error).message); }
  }

  return (
    <div className="sticky top-0 z-20 rounded-xl border border-tk-border bg-tk-card/95 p-3 shadow-sm backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span><span className="text-tk-muted">Total HT </span><strong>{fcfa(totalHT)}</strong></span>
        <span><span className="text-tk-muted">TVA </span><strong>{fcfa(tva)}</strong></span>
        <span><span className="text-tk-muted">TTC </span><strong>{fcfa(totalTTC)}</strong></span>
        {marche.montantPrevisionnelHT ? (
          <span><span className="text-tk-muted">Prévisionnel HT </span><strong>{fcfa(marche.montantPrevisionnelHT)}</strong>
            {oab.ecartPrevisionnelPct !== null && <span className="ml-1 text-tk-muted">({oab.ecartPrevisionnelPct > 0 ? '+' : ''}{oab.ecartPrevisionnelPct.toLocaleString('fr-FR')} %)</span>}</span>
        ) : null}
        <span className={`inline-flex items-center gap-1 font-semibold ${couleur}`} title={oab.message}>
          <Icone className="h-4 w-4" />
          {oab.statut === 'CONFORME' ? 'Dans les bornes' : oab.statut === 'ANORMALEMENT_BASSE' ? 'Offre anormalement basse' : oab.statut === 'ANORMALEMENT_ELEVEE' ? 'Offre anormalement élevée' : 'Prévisionnel à saisir'}
        </span>
        <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${marche.utiliserMercuriale ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300' : 'border-slate-500/40 text-slate-600 dark:text-slate-300'}`}>
          {marche.utiliserMercuriale ? 'Mercuriale' : 'Prix libre'}
        </span>
        <button type="button" onClick={() => setOuvert((o) => !o)} className="ml-auto inline-flex items-center gap-1 text-tk-accent">
          <Settings2 className="h-4 w-4" /> Paramètres de prix
        </button>
      </div>

      {ouvert && (
        <div className="mt-3 grid gap-3 border-t border-tk-border pt-3 text-sm md:grid-cols-5">
          <label className="flex items-center gap-2 md:col-span-5">
            <input type="checkbox" checked={marche.utiliserMercuriale} onChange={(e) => void enregistrer({ utiliserMercuriale: e.target.checked })} />
            Utiliser la mercuriale (décoché : prix libres, aucune alerte sur les nouvelles lignes)
          </label>
          <label className="text-tk-muted">Montant prévisionnel HT (E)
            <input inputMode="numeric" className={`${champ} mt-1`} value={prev} onChange={(e) => setPrev(e.target.value)}
              onBlur={() => void enregistrer({ montantPrevisionnelHT: prev.trim() ? nombre(prev) : null })} /></label>
          <label className="text-tk-muted">Moyenne des offres (P, facultatif)
            <input inputMode="numeric" placeholder="notre offre" className={`${champ} mt-1`} value={moyenneP} onChange={(e) => setMoyenneP(e.target.value)} /></label>
          <label className="text-tk-muted">Coefficient bas
            <input inputMode="decimal" className={`${champ} mt-1`} value={bas} onChange={(e) => setBas(e.target.value)}
              onBlur={() => void enregistrer({ coefOabBas: nombre(bas) })} /></label>
          <label className="text-tk-muted">Coefficient haut
            <input inputMode="decimal" className={`${champ} mt-1`} value={haut} onChange={(e) => setHaut(e.target.value)}
              onBlur={() => void enregistrer({ coefOabHaut: nombre(haut) })} /></label>
          {/* Planning · délai d'exécution du marché */}
          <label className="text-tk-muted">Délai d’exécution (jours)
            <input type="number" min={1} className={`${champ} mt-1`} value={delai} onChange={(e) => setDelai(e.target.value)}
              onBlur={() => void enregistrer({ delaiExecutionJours: delai.trim() ? Number(delai) : null })} /></label>
          {/* Planning · date de démarrage : la date de fin se calcule avec le délai (exigée pour un délai court) */}
          <label className="text-tk-muted">Date de démarrage{Number(delai) > 0 && Number(delai) <= DELAI_COURT_JOURS && !demarrage && <span className="text-orange-600"> *</span>}
            <input type="date" className={`${champ} mt-1`} value={demarrage} onChange={(e) => setDemarrage(e.target.value)}
              onBlur={() => void enregistrer({ dateDemarrage: demarrage || null })} />
            {demarrage && Number(delai) > 0 && <span className="mt-1 block text-xs">Fin : {dateCourte(dateFin(demarrage, Number(delai)))}</span>}
          </label>
          {/* Date limite facultative à la création : renseignable ici dès qu'elle est connue */}
          <label className="text-tk-muted">Date limite de dépôt
            <input type="date" className={`${champ} mt-1`} value={dateDepot} onChange={(e) => setDateDepot(e.target.value)}
              onBlur={() => void enregistrer({ dateLimiteDepot: dateDepot ? `${dateDepot}T09:00` : null })} /></label>
          <div className="text-xs text-tk-muted">
            M = 0,6 E + 0,4 P{oab.moyennePonderee !== null && <> = {fcfa(oab.moyennePonderee)}</>}<br />
            {oab.borneBasse !== null && <>Bornes : {fcfa(oab.borneBasse)} à {fcfa(oab.borneHaute!)}</>}
          </div>
          <p className="text-xs text-orange-700 dark:text-orange-300 md:col-span-5">
            Vérifiez les coefficients dans les DPAO / DPDPx de ce dossier (0,85 en général, parfois 0,95). Avant l’ouverture des plis, P est inconnue : le contrôle est une estimation.
          </p>
          {erreur && <p className="text-red-600 dark:text-red-300 md:col-span-5">{erreur}</p>}
        </div>
      )}
    </div>
  );
}
