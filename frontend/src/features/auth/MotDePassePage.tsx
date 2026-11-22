// Partie 26 — Changement du mot de passe
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, Save } from 'lucide-react';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { useAuth } from '@frontend/contexts/AuthContext';
import { changerMotDePasse, enregistrerJeton } from '@frontend/features/auth/auth.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

export function MotDePassePage() {
  const { user, rafraichir } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ actuel: '', nouveau: '', confirmation: '' });
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (f.nouveau.length < 8) return setErreur('Le nouveau mot de passe doit contenir au moins 8 caractères.');
    if (f.nouveau !== f.confirmation) return setErreur('Les deux mots de passe ne correspondent pas.');
    setEnCours(true);
    try {
      // Le serveur renvoie un nouveau jeton, débarrassé de la restriction « mot de passe à changer »
      const { token } = await changerMotDePasse(f.actuel, f.nouveau);
      enregistrerJeton(token);
      await rafraichir();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="max-w-xl">
      <PageBanner titre="Changer le mot de passe" description={user?.email ?? ''} icone={<KeyRound className="h-5 w-5" />} />
      {user?.doitChangerMotDePasse && (
        <p className="mb-4 rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-sm text-orange-700 dark:text-orange-300">
          Première connexion : ce compte utilise un mot de passe par défaut. Choisissez un mot de passe personnel pour accéder au logiciel.
        </p>
      )}
      <form onSubmit={soumettre} className="space-y-4 rounded-xl border border-tk-border bg-tk-card p-6">
        {([['actuel', 'Mot de passe actuel', 'current-password'], ['nouveau', 'Nouveau mot de passe (8 caractères min.)', 'new-password'],
          ['confirmation', 'Confirmation du nouveau mot de passe', 'new-password']] as const).map(([k, libelle, auto]) => (
          <label key={k} className="block text-sm text-tk-muted">{libelle}
            <input type="password" required autoComplete={auto} className={`${champ} mt-1`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </label>
        ))}
        {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
        <button type="submit" disabled={enCours}
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer
        </button>
      </form>
    </div>
  );
}
