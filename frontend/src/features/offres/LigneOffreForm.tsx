// Partie 19.2 · Saisie d'une ligne d'offre financière avec contrôle mercuriale en direct
import { useEffect, useState } from 'react';
import { BadgeCheck, Loader2 } from 'lucide-react';
import { AlerteStatut } from '@frontend/components/AlerteStatut';
import { verifierLigne, type ResultatVerificationLigne } from '@frontend/features/offres/offres.api';
import { EPICENTRES } from '@domain/entities';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Aide, Explication } from '@frontend/components/Aide';
const fcfa = (n: number) => `${new Intl.NumberFormat('fr-FR').format(n)} FCFA`;
const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

export function LigneOffreForm() {
  const [codeArticle, setCodeArticle] = useState('');
  const [epicentre, setEpicentre] = useState<string>(EPICENTRES[0]);
  const [prix, setPrix] = useState('');
  const [resultat, setResultat] = useState<ResultatVerificationLigne | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);

  // Vérification automatique 400 ms après la dernière frappe (annule la requête précédente)
  useEffect(() => {
    const prixSaisi = Number(prix.replace(/\s/g, '').replace(',', '.'));
    if (!codeArticle.trim() || prix.trim() === '' || Number.isNaN(prixSaisi)) {
      setResultat(null);
      setErreur(null);
      return;
    }
    const ctrl = new AbortController();
    const minuteur = setTimeout(async () => {
      setChargement(true);
      try {
        setResultat(await verifierLigne(prixSaisi, codeArticle.trim(), epicentre, ctrl.signal));
        setErreur(null);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          setResultat(null);
          setErreur('Backend injoignable ou réponse invalide : ' + (e as Error).message);
        }
      } finally {
        if (!ctrl.signal.aborted) setChargement(false);
      }
    }, 400);
    return () => { clearTimeout(minuteur); ctrl.abort(); };
  }, [codeArticle, epicentre, prix]);

  return (
    <div className="space-y-6">
    <PageBanner titre="Contrôle Mercuriale" description="Vérification d'un prix unitaire avant de l'inscrire dans l'offre"
      icone={<BadgeCheck className="h-5 w-5" />} />
    {/* Partie 13.3 · Rôle de la page */}
    <Explication>
      Compare vos prix avec les plafonds officiels de l'ARCOP pour éviter les rejets : au-dessus du prix maximum, l'offre
      est en surfacturation ; en dessous de 70 % du prix moyen, elle risque d'être jugée anormalement basse.
    </Explication>
    <section className="rounded-xl border border-tk-border bg-tk-card bg-tk-halo p-6">
      <h2 className="mb-4 text-lg font-semibold">Prix à contrôler</h2>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm text-tk-muted">
          Code article<Aide texte="Code de l'article dans la mercuriale (colonne Code), par exemple 12.04. Consultez la page Mercuriale pour le retrouver." />
          <input className={`${champ} mt-1`} value={codeArticle} onChange={(e) => setCodeArticle(e.target.value)} placeholder="ex : 12.04" />
        </label>
        <label className="text-sm text-tk-muted">
          Épicentre<Aide texte="Ville de référence de la mercuriale : celle du lieu d'exécution du marché." />
          <select className={`${champ} mt-1`} value={epicentre} onChange={(e) => setEpicentre(e.target.value)}>
            {EPICENTRES.map((ep) => <option key={ep}>{ep}</option>)}
          </select>
        </label>
        <label className="text-sm text-tk-muted">
          Prix unitaire HT (FCFA)
          <input className={`${champ} mt-1`} inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} placeholder="ex : 600000" />
        </label>
      </div>

      <div className="mt-5 min-h-16">
        {chargement && <p className="flex items-center gap-2 text-sm text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Vérification…</p>}
        {!chargement && erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
        {!chargement && resultat && (
          <div className="space-y-3">
            <AlerteStatut statut={resultat.statut} message={resultat.message} />
            {resultat.article && (
              <p className="text-sm text-tk-muted">
                {resultat.article.designation} ({resultat.article.unite}, {resultat.article.anneeVersion}) : min {fcfa(resultat.article.prixMinimum)} · moyen {fcfa(resultat.article.prixMoyen)} · max {fcfa(resultat.article.prixMaximum)}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
    </div>
  );
}
