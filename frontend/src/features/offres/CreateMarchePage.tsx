// Partie 19.3 · Création d'un marché (soumission), puis redirection vers la saisie des lignes
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PlusCircle, Loader2 } from 'lucide-react';
import { EPICENTRES } from '@domain/entities';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { creerMarche } from '@frontend/features/marches/marches.api';
import { joindreDao } from '@frontend/features/dossiers/archives.api';
import { ChampDao, ChampsProjet, lireProjetAdresse, versApiProjet } from '@frontend/features/offres/ChampsProjet';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export function CreateMarchePage() {
  const navigate = useNavigate();
  const [f, setF] = useState({
    objetMarche: '', numeroDao: '', autoriteContractante: '', dateLimite: '',
    epicentreExecution: EPICENTRES[0] as string, montantCautionExige: '', nomPrm: '',
  });
  // Projet · type de procédure et nature du marché
  const [adresse] = useSearchParams();
  const [projet, setProjet] = useState(() => lireProjetAdresse(adresse));
  // Dossier · le DAO est obligatoire (chaque dossier repose sur son DAO)
  const [dao, setDao] = useState<File | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const maj = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    // Date seule : on retient la fin de journée (23 h 59) comme heure limite de dépôt
    if (f.dateLimite && f.dateLimite < aujourdhui()) return setErreur('La date limite de dépôt doit être aujourd’hui ou plus tard.');
    const caution = Number(f.montantCautionExige);
    if (!(caution > 0)) return setErreur('Le montant de la caution doit être positif.');
    if (!dao) return setErreur('Joignez le DAO du dossier : sans DAO, pas de dossier.');
    setEnCours(true);
    try {
      const m = await creerMarche({
        objetMarche: f.objetMarche, numeroDao: f.numeroDao, autoriteContractante: f.autoriteContractante,
        epicentreExecution: f.epicentreExecution, dateLimiteDepot: f.dateLimite ? `${f.dateLimite}T23:59` : null, montantCautionExige: caution,
        nomPrm: f.nomPrm, ...versApiProjet(projet),
      });
      await joindreDao(m.id, dao);
      navigate(`/marches/${m.id}`);
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    // Partie 19.3 : centrer la page et regrouper les champs courts pour limiter la hauteur.
    <div className="mx-auto w-full max-w-6xl">
      <PageBanner titre="Nouveau marché" description="Renseignez l’appel d’offres, puis saisissez les lignes de votre offre financière"
        icone={<PlusCircle className="h-5 w-5" />} />
      <form onSubmit={soumettre} className="grid w-full grid-cols-1 gap-6 rounded-xl border border-tk-border bg-tk-card p-6 md:grid-cols-2">
        <ChampsProjet valeurs={projet} onChange={setProjet} className="md:col-span-2" />
        <ChampDao fichier={dao} onChange={setDao} className="md:col-span-2" />
        <label className="text-sm text-tk-muted md:col-span-2">Titre (objet du marché)
          {/* Partie 19.3 · Objet souvent long : zone de texte sur plusieurs lignes */}
          <textarea required rows={3} className={`${champ} mt-1 resize-y`} placeholder="Fourniture de matériel informatique" value={f.objetMarche} onChange={maj('objetMarche')} />
        </label>
        <label className="text-sm text-tk-muted">Numéro du DAO
          <input required className={`${champ} mt-1`} placeholder="AOO N°2026-042" value={f.numeroDao} onChange={maj('numeroDao')} />
        </label>
        <label className="text-sm text-tk-muted">Date limite de dépôt
          <input type="date" min={aujourdhui()} className={`${champ} mt-1`} value={f.dateLimite} onChange={maj('dateLimite')} />
        </label>
        <label className="text-sm text-tk-muted md:col-span-2">Autorité contractante
          {/* Partie 3.1 · 255 caractères au plus (colonne de la base), compteur visible */}
          <input required maxLength={255} className={`${champ} mt-1`} placeholder="Ministère de la Santé" value={f.autoriteContractante} onChange={maj('autoriteContractante')} />
          <span className={`mt-1 block text-right text-xs ${f.autoriteContractante.length >= 240 ? 'text-orange-600 dark:text-orange-300' : 'text-tk-muted'}`}>{f.autoriteContractante.length}/255</span>
        </label>
        <label className="text-sm text-tk-muted md:col-span-2">Personne Responsable des Marchés (PRM), facultatif
          <input className={`${champ} mt-1`} placeholder="Nom de la PRM (« À l’attention de » dans la lettre)" value={f.nomPrm} onChange={maj('nomPrm')} />
        </label>
        <label className="text-sm text-tk-muted">Épicentre d’exécution
          <select className={`${champ} mt-1`} value={f.epicentreExecution} onChange={maj('epicentreExecution')}>
            {EPICENTRES.map((ep) => <option key={ep}>{ep}</option>)}
          </select>
        </label>
        <label className="text-sm text-tk-muted">Caution exigée (FCFA)
          <input required type="number" min={1} className={`${champ} mt-1`} value={f.montantCautionExige} onChange={maj('montantCautionExige')} />
        </label>

        {erreur && <p className="text-sm text-red-600 dark:text-red-300 md:col-span-2">{erreur}</p>}
        <div className="flex justify-end gap-2 md:col-span-2">
          <button type="button" onClick={() => navigate('/marches')} className="rounded-lg border border-tk-border px-4 py-2 text-sm hover:bg-tk-panel">Annuler</button>
          <button type="submit" disabled={enCours}
            className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />} Créer
          </button>
        </div>
      </form>
    </div>
  );
}
