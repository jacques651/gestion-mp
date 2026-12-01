// Partie 10 · Matériel de l'entreprise et justificatifs (facture, carte grise, mise à disposition)
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FileDown, Loader2, Paperclip, PenLine, Plus, Save, Trash2, Truck, X } from 'lucide-react';
import {
  APPARTENANCES, LIBELLES_APPARTENANCE, LIBELLES_JUSTIFICATIF, TYPES_JUSTIFICATIF, validerMateriel,
  type Appartenance, type DonneesMateriel, type Materiel, type TypeJustificatif,
} from '@domain/entities';
import { ageEtat } from '@domain/rules/materiel.rules';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import {
  creerMateriel, envoyerJustificatif, listerMateriels, majMateriel, retirerJustificatif, supprimerMateriel, telechargerJustificatif,
} from '@frontend/features/references/references.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm text-tk-text outline-none focus:border-tk-accent';
const VIDE = { designation: '', quantite: '1', annee: '', etat: 'Bon', appartenance: 'PROPRE' as Appartenance, immatriculation: '', marque: '', proprietaireNom: '', proprietaireQualite: '' };

export function MaterielPage({ initiaux }: { initiaux?: Materiel[] }) {
  const [liste, setListe] = useState<Materiel[] | null>(initiaux ?? null);
  const [f, setF] = useState(VIDE);
  const [edition, setEdition] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [enCours, setEnCours] = useState(false);
  const charger = useCallback(() => listerMateriels().then(setListe).catch(setErreurChargement), []);
  useEffect(() => { if (!initiaux) void charger(); }, [charger, initiaux]);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    const d: DonneesMateriel = { designation: f.designation, quantite: Number(f.quantite), annee: f.annee ? Number(f.annee) : null, etat: f.etat, appartenance: f.appartenance, immatriculation: f.immatriculation || null,
      marque: f.marque || null, proprietaireNom: f.proprietaireNom || null, proprietaireQualite: f.proprietaireQualite || null };
    const p = validerMateriel(d);
    if (p.length) return setErreur(`À corriger : ${p.join(', ')}.`);
    setEnCours(true); setErreur(null);
    try {
      if (edition === null) await creerMateriel(d); else await majMateriel(edition, d);
      setF(VIDE); setEdition(null); await charger();
    } catch (err) { setErreur((err as Error).message); } finally { setEnCours(false); }
  }
  const modifier = (m: Materiel) => {
    setEdition(m.id);
    setF({ designation: m.designation, quantite: String(m.quantite), annee: m.annee ? String(m.annee) : '', etat: m.etat, appartenance: m.appartenance, immatriculation: m.immatriculation ?? '',
      marque: m.marque ?? '', proprietaireNom: m.proprietaireNom ?? '', proprietaireQualite: m.proprietaireQualite ?? '' });
  };
  async function joindre(m: Materiel, type: TypeJustificatif, fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    try { await envoyerJustificatif(m.id, type, fichier); await charger(); } catch (e) { setErreur((e as Error).message); }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageBanner titre="Matériel" description="Parc de l’entreprise et justificatifs : le tableau du matériel exigé par chaque DAO est rempli automatiquement" icone={<Truck className="h-5 w-5" />} />
      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} onReessayer={charger} />}

      <form onSubmit={enregistrer} className="grid gap-3 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-6">
        <input aria-label="Désignation" placeholder="Désignation (type, capacité) : Camion benne 10 m³" maxLength={255} className={`${champ} md:col-span-3`} value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} />
        <input aria-label="Immatriculation" placeholder="Immatriculation / n° série" maxLength={50} className={champ} value={f.immatriculation} onChange={(e) => setF({ ...f, immatriculation: e.target.value })} />
        <input aria-label="Quantité" type="number" min={1} className={champ} value={f.quantite} onChange={(e) => setF({ ...f, quantite: e.target.value })} />
        <input aria-label="Année de mise en service" type="number" placeholder="Année" min={1950} max={new Date().getFullYear()} className={champ} value={f.annee} onChange={(e) => setF({ ...f, annee: e.target.value })} />
        <select aria-label="État" className={champ} value={f.etat} onChange={(e) => setF({ ...f, etat: e.target.value })}>
          {['Neuf', 'Très bon', 'Bon', 'Passable'].map((x) => <option key={x}>{x}</option>)}
        </select>
        <select aria-label="Appartenance" className={`${champ} md:col-span-2`} value={f.appartenance} onChange={(e) => setF({ ...f, appartenance: e.target.value as Appartenance })}>
          {APPARTENANCES.map((a) => <option key={a} value={a}>{LIBELLES_APPARTENANCE[a]}</option>)}
        </select>
        <input aria-label="Marque" placeholder="Marque (ex. : Renault)" maxLength={80} className={champ} value={f.marque} onChange={(e) => setF({ ...f, marque: e.target.value })} />
        {/* Dossier modèle · propriétaire du matériel loué ou mis à disposition : il signe l'attestation de mise à disposition */}
        {f.appartenance !== 'PROPRE' && (<>
          <input aria-label="Propriétaire" placeholder="Nom du propriétaire (signataire de l’attestation)" maxLength={150} className={`${champ} md:col-span-2`} value={f.proprietaireNom} onChange={(e) => setF({ ...f, proprietaireNom: e.target.value })} />
          <input aria-label="Qualité du propriétaire" placeholder="Qualité et coordonnées (ex. : Gérant de MAV/BTP, 02 BP 6156 Ouaga 02, Tél …)" maxLength={300} className={`${champ} md:col-span-3`} value={f.proprietaireQualite} onChange={(e) => setF({ ...f, proprietaireQualite: e.target.value })} />
        </>)}
        <div className="flex gap-2 md:col-span-3">
          <button type="submit" disabled={enCours} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : edition === null ? <Plus className="h-4 w-4" /> : <Save className="h-4 w-4" />} {edition === null ? 'Ajouter' : 'Enregistrer'}
          </button>
          {edition !== null && <button type="button" title="Annuler" onClick={() => { setEdition(null); setF(VIDE); }} className="rounded-lg border border-tk-border p-2"><X className="h-4 w-4" /></button>}
        </div>
        {erreur && <p className="text-sm text-red-600 dark:text-red-300 md:col-span-6">{erreur}</p>}
      </form>

      <div className="w-full overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-tk-border text-tk-muted">
            <tr><th className="p-3">Description</th><th className="p-3">Qté</th><th className="p-3">Âge et état</th><th className="p-3">Appartenance</th><th className="p-3">Justificatifs (PDF, PNG, JPG)</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {liste === null && <tr><td colSpan={6} className="p-4 text-tk-muted">Chargement…</td></tr>}
            {liste?.length === 0 && <tr><td colSpan={6} className="p-4 text-tk-muted">Aucun matériel enregistré.</td></tr>}
            {liste?.map((m) => (
              <tr key={m.id} className="border-b border-tk-border align-top last:border-0">
                <td className="p-3 font-semibold">{m.designation}{m.immatriculation && <span className="block text-xs font-normal text-tk-muted">{m.immatriculation}</span>}</td>
                <td className="p-3">{m.quantite}</td><td className="p-3">{ageEtat(m)}</td><td className="p-3">{LIBELLES_APPARTENANCE[m.appartenance]}</td>
                <td className="space-y-1 p-3">
                  {TYPES_JUSTIFICATIF.map((t) => {
                    const j = m.justificatifs.find((x) => x.type === t);
                    return (
                      <div key={t} className="flex items-center gap-2 text-xs">
                        <span className="w-32 text-tk-muted">{LIBELLES_JUSTIFICATIF[t]}</span>
                        {j ? (
                          <>
                            <button type="button" onClick={() => void telechargerJustificatif(m.id, t, j.nomOrigine || `${t}.pdf`)} className="inline-flex items-center gap-1 text-tk-accent underline"><FileDown className="h-3.5 w-3.5" /> {j.nomOrigine || 'fichier'}</button>
                            <button type="button" title="Retirer" onClick={() => void retirerJustificatif(m.id, t).then(charger)} className="text-tk-muted hover:text-red-500"><X className="h-3.5 w-3.5" /></button>
                          </>
                        ) : (
                          <label className="inline-flex cursor-pointer items-center gap-1 text-tk-accent"><Paperclip className="h-3.5 w-3.5" /> Joindre
                            <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => { void joindre(m, t, e.target.files?.[0]); e.target.value = ''; }} /></label>
                        )}
                      </div>
                    );
                  })}
                </td>
                <td className="whitespace-nowrap p-3 text-right">
                  <button type="button" title="Modifier" onClick={() => modifier(m)} className="rounded-md p-1.5 text-tk-muted hover:text-tk-accent"><PenLine className="h-4 w-4" /></button>
                  <button type="button" title="Supprimer" onClick={() => void supprimerMateriel(m.id).then(charger).catch((e) => setErreur((e as Error).message))} className="rounded-md p-1.5 text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
