// Lot 4 · Équipe de l'entreprise et circuit de validation des dossiers (2 ou 3 niveaux)
import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { SignatureEntreprise } from '@frontend/features/validation/SignatureEntreprise';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ajouterMembre, enregistrerCircuit, getCircuit, getEquipe, type Circuit, type Membre } from '@frontend/features/validation/validation.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm text-tk-text outline-none focus:border-tk-accent';
const carte = 'w-full rounded-xl border border-tk-border bg-tk-card p-5';
const NOMS_NIVEAUX = ['', 'Niveau 1 (ex. : chef de service)', 'Niveau 2 (ex. : directeur)', 'Niveau 3 (ex. : direction générale)'];

export function EquipeValidationPage() {
  const [membres, setMembres] = useState<Membre[]>([]);
  const [gestionnaire, setGestionnaire] = useState(false);
  const [circuit, setCircuit] = useState<Circuit>({ niveaux: 0, validateurs: { 1: [], 2: [], 3: [] } });
  const [f, setF] = useState({ nom: '', email: '', motDePasse: '' });
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    getEquipe().then((e) => { setMembres(e.membres); setGestionnaire(e.gestionnaire); }).catch((e) => setMessage({ ok: false, texte: (e as Error).message }));
    getCircuit().then(setCircuit).catch(() => undefined);
  }, []);
  const nom = (id: number) => { const m = membres.find((x) => x.id === id); return m ? m.nom ?? m.email : `#${id}`; };

  async function ajouter(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    try {
      setMembres(await ajouterMembre(f));
      setMessage({ ok: true, texte: `Compte créé pour ${f.nom}. Communiquez-lui son email et le mot de passe provisoire : il le changera à sa première connexion.` });
      setF({ nom: '', email: '', motDePasse: '' });
    } catch (err) { setMessage({ ok: false, texte: (err as Error).message }); }
  }
  const basculer = (niveau: number, id: number) => setCircuit((c) => {
    const l = c.validateurs[niveau] ?? [];
    return { ...c, validateurs: { ...c.validateurs, [niveau]: l.includes(id) ? l.filter((x) => x !== id) : [...l, id] } };
  });
  async function sauver() {
    setEnCours(true); setMessage(null);
    try {
      setCircuit(await enregistrerCircuit(circuit));
      setMessage({ ok: true, texte: circuit.niveaux ? `Circuit à ${circuit.niveaux} niveaux enregistré : chaque dossier devra être validé avant le dossier final.` : 'Circuit désactivé.' });
    } catch (err) { setMessage({ ok: false, texte: (err as Error).message }); } finally { setEnCours(false); }
  }

  return (
    <div className="mx-auto w-full space-y-6">
      <PageBanner titre="Équipe, validation et signature" description="Les comptes de vos collègues et le circuit de validation : un dossier n’est finalisé qu’après 2 ou 3 validations par des personnes différentes."
        icone={<ShieldCheck className="h-5 w-5" />} />
      {message && <p role="status" className={`rounded-lg border p-3 text-sm ${message.ok ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'}`}>{message.texte}</p>}
      {!gestionnaire && <p className="rounded-lg border border-tk-border bg-tk-card p-3 text-sm text-tk-muted">Seul le gestionnaire de l’entreprise (le premier compte créé) peut ajouter des collègues et régler le circuit.</p>}

      <div className={carte}>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Users className="h-5 w-5 text-tk-accent" /> Équipe ({membres.length})</h2>
        <ul className="mb-4 divide-y divide-tk-border text-sm">
          {membres.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-semibold">{m.nom ?? m.email}</span><span className="text-tk-muted">{m.email}</span>
              {m.gestionnaire && <span className="rounded-full bg-tk-accent/15 px-2 py-0.5 text-xs font-semibold text-tk-accent">Gestionnaire</span>}
              {m.doitChangerMotDePasse && <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-xs text-orange-700 dark:text-orange-300">Mot de passe provisoire</span>}
            </li>
          ))}
        </ul>
        {gestionnaire && (
          <form onSubmit={(e) => void ajouter(e)} className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
            <input aria-label="Nom" required className={champ} placeholder="Nom (ex. : Chef de service)" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} />
            <input aria-label="Email" required type="email" className={champ} placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <input aria-label="Mot de passe provisoire" required minLength={8} className={champ} placeholder="Mot de passe provisoire (8 caractères)" value={f.motDePasse} onChange={(e) => setF({ ...f, motDePasse: e.target.value })} />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-tk-accent px-3 py-2 text-sm font-semibold text-white"><UserPlus className="h-4 w-4" /> Ajouter</button>
          </form>
        )}
      </div>

      {/* Lot 3 · Signature et cachet apposés sur le dossier final validé */}
      <SignatureEntreprise />

      <div className={carte}>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="h-5 w-5 text-tk-accent" /> Circuit de validation</h2>
        <p className="mb-4 text-sm text-tk-muted">Quand le monteur a fini, il soumet le dossier : il monte automatiquement au niveau 1, puis au niveau 2 (puis 3). Chaque validateur peut le renvoyer avec un commentaire. Une même personne ne valide qu’une fois.</p>
        <div role="radiogroup" aria-label="Nombre de niveaux" className="mb-4 flex flex-wrap gap-2">
          {([[0, 'Désactivé'], [2, '2 validations'], [3, '3 validations']] as const).map(([n, t]) => (
            <button key={n} type="button" role="radio" aria-checked={circuit.niveaux === n} disabled={!gestionnaire} onClick={() => setCircuit((c) => ({ ...c, niveaux: n }))}
              className={`rounded-lg border-2 px-4 py-2 text-sm font-semibold ${circuit.niveaux === n ? 'border-tk-accent bg-tk-accent/10 text-tk-accent' : 'border-tk-border'}`}>{t}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: circuit.niveaux }, (_, i) => i + 1).map((n) => (
            <div key={n} className="rounded-lg border border-tk-border p-3">
              <p className="mb-2 font-semibold">{NOMS_NIVEAUX[n]}</p>
              {membres.map((m) => (
                <label key={m.id} className="flex items-center gap-2 py-1 text-sm">
                  <input type="checkbox" disabled={!gestionnaire} checked={(circuit.validateurs[n] ?? []).includes(m.id)} onChange={() => basculer(n, m.id)} /> {m.nom ?? m.email}
                </label>
              ))}
              {!(circuit.validateurs[n] ?? []).length && <p className="text-xs text-orange-600">Désignez au moins un validateur.</p>}
              {(circuit.validateurs[n] ?? []).length > 0 && <p className="mt-1 flex items-center gap-1 text-xs text-tk-muted"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {(circuit.validateurs[n] ?? []).map(nom).join(', ')}</p>}
            </div>
          ))}
        </div>
        {membres.length < 2 && circuit.niveaux > 0 && <p className="mt-3 text-sm text-orange-600 dark:text-orange-300">Ajoutez d’abord vos collègues : chaque niveau doit être validé par une personne différente du monteur.</p>}
        {gestionnaire && (
          <button type="button" disabled={enCours} onClick={() => void sauver()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {enCours && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer le circuit</button>
        )}
      </div>
    </div>
  );
}
