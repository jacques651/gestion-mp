// Partie 8 — Fenêtre de création d'un marché
import { useState, type FormEvent } from 'react';
import { X, Loader2, Plus } from 'lucide-react';
import { EPICENTRES, type EntrepriseResume, type MarcheVue } from '@domain/entities';
import { joindreDao } from '@frontend/features/dossiers/archives.api';
import { ChampDao, ChampsProjet, PROJET_VIDE, versApiProjet } from '@frontend/features/offres/ChampsProjet';
import { creerMarche } from '@frontend/features/marches/marches.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

/** Valeur minimale du champ datetime-local : maintenant, à la minute près (heure locale). */
function maintenantLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function MarcheFormModal({ entreprises, onFermer, onCree }: {
  entreprises: EntrepriseResume[];
  onFermer: () => void;
  onCree: (m: MarcheVue) => void;
}) {
  const [f, setF] = useState({
    entrepriseId: entreprises[0]?.id ?? 0, numeroDao: '', autoriteContractante: '', objetMarche: '',
    epicentreExecution: EPICENTRES[0] as string, dateLimiteDepot: '', montantCautionExige: '',
  });
  const [projet, setProjet] = useState(PROJET_VIDE);
  const [dao, setDao] = useState<File | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const maj = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function soumettre(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null);
    // Contrôles côté client (repris côté serveur)
    if (f.dateLimiteDepot && new Date(f.dateLimiteDepot).getTime() <= Date.now()) return setErreur('La date limite de dépôt doit être dans le futur.');
    const caution = Number(f.montantCautionExige);
    if (!(caution > 0)) return setErreur('Le montant de la caution doit être positif.');
    if (!dao) return setErreur('Joignez le DAO du dossier : sans DAO, pas de dossier.');
    setEnCours(true);
    try {
      const m = await creerMarche({ ...f, entrepriseId: Number(f.entrepriseId), montantCautionExige: caution, ...versApiProjet(projet) });
      await joindreDao(m.id, dao);
      onCree(m);
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onFermer} role="dialog" aria-modal="true">
      <form onSubmit={soumettre} onClick={(e) => e.stopPropagation()}
        className="grid max-h-[90vh] w-full max-w-2xl gap-4 overflow-y-auto rounded-xl border border-tk-border bg-tk-card p-6 shadow-2xl sm:grid-cols-2">
        <div className="flex items-center justify-between sm:col-span-2">
          <h3 className="text-lg font-semibold">Nouveau marché</h3>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="rounded-md p-1 text-tk-muted hover:bg-tk-panel"><X className="h-5 w-5" /></button>
        </div>

        <label className="text-sm text-tk-muted sm:col-span-2">Entreprise soumissionnaire
          <select className={`${champ} mt-1`} value={f.entrepriseId} onChange={maj('entrepriseId')}>
            {entreprises.map((e) => <option key={e.id} value={e.id}>{e.raisonSociale} (IFU {e.ifu})</option>)}
          </select>
        </label>
        {/* Projet · type de procédure et nature du marché */}
        <ChampsProjet valeurs={projet} onChange={setProjet} className="sm:col-span-2" />
        <ChampDao fichier={dao} onChange={setDao} className="sm:col-span-2" />
        <label className="text-sm text-tk-muted">Numéro du DAO
          <input required className={`${champ} mt-1`} placeholder="AOO N°2026-042" value={f.numeroDao} onChange={maj('numeroDao')} />
        </label>
        <label className="text-sm text-tk-muted">Autorité contractante
          <input required className={`${champ} mt-1`} value={f.autoriteContractante} onChange={maj('autoriteContractante')} />
        </label>
        <label className="text-sm text-tk-muted sm:col-span-2">Objet du marché
          <input required className={`${champ} mt-1`} value={f.objetMarche} onChange={maj('objetMarche')} />
        </label>
        <label className="text-sm text-tk-muted">Épicentre d'exécution
          <select className={`${champ} mt-1`} value={f.epicentreExecution} onChange={maj('epicentreExecution')}>
            {EPICENTRES.map((ep) => <option key={ep}>{ep}</option>)}
          </select>
        </label>
        <label className="text-sm text-tk-muted">Date limite de dépôt (facultatif)
          <input type="datetime-local" min={maintenantLocal()} className={`${champ} mt-1`} value={f.dateLimiteDepot} onChange={maj('dateLimiteDepot')} />
        </label>
        <label className="text-sm text-tk-muted">Caution exigée (FCFA)
          <input required type="number" min={1} className={`${champ} mt-1`} value={f.montantCautionExige} onChange={maj('montantCautionExige')} />
        </label>

        {erreur && <p className="text-sm text-red-600 dark:text-red-300 sm:col-span-2">{erreur}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onFermer} className="rounded-lg border border-tk-border px-4 py-2 text-sm hover:bg-tk-panel">Annuler</button>
          <button type="submit" disabled={enCours} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Créer le marché
          </button>
        </div>
      </form>
    </div>
  );
}
