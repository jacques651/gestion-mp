// Partie 22.4 / 24.2 — Inscription (crée le compte et l'entreprise), carte deux colonnes
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, Loader2, User, Mail, Lock, Building2, Hash } from 'lucide-react';
import { register } from '@frontend/features/auth/auth.api';
import { AuthCard, boutonAuth } from '@frontend/features/auth/AuthCard';
import { CadreChamp, saisieCadre } from '@frontend/components/Brand/Marque';

export function RegisterPage() {
  const navigate = useNavigate();
  const [f, setF] = useState({ nom: '', email: '', motDePasse: '', confirmation: '', entrepriseNom: '', entrepriseIfu: '' });
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (f.motDePasse.length < 8) return setErreur('Le mot de passe doit contenir au moins 8 caractères.');
    if (f.motDePasse !== f.confirmation) return setErreur('Les deux mots de passe ne correspondent pas.');
    setEnCours(true);
    try {
      const { confirmation: _c, ...donnees } = f;
      await register(donnees);
      navigate('/login', { replace: true, state: { inscrit: f.email } });
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  const champ = (k: keyof typeof f, libelle: string, icone: ReactNode, props: Record<string, unknown> = {}) => (
    <CadreChamp libelle={libelle} icone={icone}>
      <input required aria-label={libelle.replace(' *', '')} className={saisieCadre} value={f[k]}
        onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />
    </CadreChamp>
  );

  return (
    <AuthCard titre="Créer un compte" sousTitre="Un compte par entreprise soumissionnaire">
      <form onSubmit={soumettre} className="space-y-5">
        {champ('nom', 'Nom complet *', <User className="h-4 w-4" />, { autoComplete: 'name', autoFocus: true })}
        {champ('email', 'Email *', <Mail className="h-4 w-4" />, { type: 'email', autoComplete: 'username' })}
        <div className="grid gap-5 sm:grid-cols-2">
          {champ('motDePasse', 'Mot de passe *', <Lock className="h-4 w-4" />, { type: 'password', autoComplete: 'new-password', minLength: 8, placeholder: '8 caractères min.' })}
          {champ('confirmation', 'Confirmation *', <Lock className="h-4 w-4" />, { type: 'password', autoComplete: 'new-password' })}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {champ('entrepriseNom', 'Entreprise *', <Building2 className="h-4 w-4" />)}
          {champ('entrepriseIfu', 'IFU *', <Hash className="h-4 w-4" />)}
        </div>
        {erreur && <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">{erreur}</p>}
        <button type="submit" disabled={enCours} className={boutonAuth}>
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Créer le compte
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-tk-muted">
        Déjà inscrit ? <Link to="/login" className="font-semibold text-tk-accent hover:underline">Se connecter</Link>
      </p>
    </AuthCard>
  );
}
