// Partie 7 · Gestion des pièces administratives SECOP par entreprise
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck, Plus, Trash2, FileText, Loader2, Building2 } from 'lucide-react';
import { LIBELLES_PIECE, TYPES_PIECE, type EntrepriseResume, type PieceSecopVue, type StatutPiece } from '@domain/entities';
import { aujourdhuiISO, verifierDossierComplet } from '@domain/rules/secop.rules';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Explication } from '@frontend/components/Aide';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import * as api from '@frontend/features/secop/secop.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const bouton = 'inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60';
const dateFr = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR') : '');

const BADGE: Record<StatutPiece, { classes: string; texte: (j: number) => string }> = {
  VALIDE: { classes: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', texte: (j) => `Valide (${j} j)` },
  EXPIRE_BIENTOT: { classes: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300', texte: (j) => (j === 0 ? "Expire aujourd'hui" : `Expire dans ${j} j`) },
  EXPIREE: { classes: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300', texte: (j) => `Expirée depuis ${-j} j` },
};

export function PiecesSecopPage() {
  const [entreprises, setEntreprises] = useState<EntrepriseResume[] | null>(null);
  const [entrepriseId, setEntrepriseId] = useState<number | null>(null);
  const [pieces, setPieces] = useState<PieceSecopVue[]>([]);
  const [dateDepot, setDateDepot] = useState(aujourdhuiISO());
  const [form, setForm] = useState({ typePiece: 'ASF', numeroAttestation: '', dateDelivrance: '', dateExpiration: '' });
  const [fichier, setFichier] = useState<File | null>(null);
  const [cleFichier, setCleFichier] = useState(0); // réinitialise l'input fichier
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);

  useEffect(() => {
    api.listerEntreprises().then((liste) => {
      setEntreprises(liste);
      if (liste.length) setEntrepriseId(liste[0].id);
    }).catch((e) => { setErreurChargement(e); setEntreprises([]); });
  }, []);

  const recharger = useCallback(async () => {
    if (entrepriseId != null) setPieces(await api.listerPieces(entrepriseId));
  }, [entrepriseId]);
  useEffect(() => { recharger().catch((e) => setErreur(e.message)); }, [recharger]);

  async function ajouter(ev: FormEvent) {
    ev.preventDefault();
    if (entrepriseId == null) return;
    setErreur(null);
    setEnCours(true);
    try {
      await api.ajouterPiece(entrepriseId, form, fichier);
      setForm({ ...form, numeroAttestation: '', dateDelivrance: '', dateExpiration: '' });
      setFichier(null);
      setCleFichier((k) => k + 1);
      await recharger();
    } catch (e) { setErreur((e as Error).message); }
    finally { setEnCours(false); }
  }

  async function supprimer(p: PieceSecopVue) {
    if (!window.confirm(`Supprimer ${LIBELLES_PIECE[p.typePiece]} (exp. ${dateFr(p.dateExpiration)}) ?`)) return;
    try { await api.supprimerPiece(p.id); await recharger(); } catch (e) { setErreur((e as Error).message); }
  }

  // Le PDF est protégé : on le récupère avec le jeton puis on l'ouvre localement
  async function ouvrirPdf(id: number) {
    const fenetre = window.open('', '_blank');
    try {
      const rep = await fetch(api.urlFichierPiece(id));
      if (!rep.ok) throw new Error('PDF introuvable.');
      const url = URL.createObjectURL(await rep.blob());
      if (fenetre) fenetre.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      fenetre?.close();
      setErreur((e as Error).message);
    }
  }

  const dossier = verifierDossierComplet(pieces, dateDepot);

  return (
    <div className="max-w-5xl space-y-6">
      <PageBanner titre="Dossier Administratif (SECOP)" description="Suivi des attestations et de leur validité par entreprise"
        icone={<ShieldCheck className="h-5 w-5" />} />

      {/* Partie 7 · Rôle de la page ; la liste vient des pièces réellement contrôlées par le logiciel */}
      <Explication>
        Liste des pièces obligatoires ({TYPES_PIECE.map((t) => (t === 'ATT_SOU' ? 'attestation de soumission' : t)).join(', ')}).
        Le logiciel vérifie leur validité à la date limite de dépôt : une pièce expirée ce jour-là rend le dossier incomplet.
      </Explication>

      {erreurChargement != null ? (
        <ErreurChargement erreur={erreurChargement} />
      ) : entreprises === null ? (
        <p className="flex items-center gap-2 text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>
      ) : entreprises.length === 0 ? (
        <p className="text-tk-muted">Aucune entreprise n'est rattachée à votre compte.</p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-tk-muted">
          <Building2 className="h-4 w-4" /> {entreprises[0].raisonSociale} (IFU {entreprises[0].ifu})
        </p>
      )}

      {entrepriseId != null && (
        <>
          {/* Complétude du dossier à la date de dépôt choisie */}
          <div className={`flex flex-wrap items-center gap-4 rounded-xl border p-4 ${dossier.complet
            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'}`}>
            <label className="text-sm">
              Date de dépôt visée{' '}
              <input type="date" className="ml-2 rounded-md border border-tk-border bg-tk-panel px-2 py-1 text-tk-text" value={dateDepot} onChange={(e) => setDateDepot(e.target.value)} />
            </label>
            <p className="font-semibold">
              {dossier.complet ? 'Dossier administratif complet à cette date.'
                : `Pièces manquantes ou expirées : ${dossier.manquantes.join(', ')}`}
            </p>
          </div>

          {/* Liste des pièces */}
          <div className="overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-tk-border text-tk-muted">
                <tr><th className="p-3">Type de pièce</th><th className="p-3">Numéro</th><th className="p-3">Délivrée le</th><th className="p-3">Date d'expiration</th><th className="p-3">Statut</th><th className="p-3" /></tr>
              </thead>
              <tbody>
                {pieces.length === 0 && <tr><td colSpan={6} className="p-4 text-tk-muted">Aucune pièce enregistrée.</td></tr>}
                {pieces.map((p) => (
                  <tr key={p.id} className="border-b border-tk-border last:border-0">
                    <td className="p-3">{LIBELLES_PIECE[p.typePiece]}</td>
                    <td className="p-3">{p.numeroAttestation}</td>
                    <td className="p-3">{dateFr(p.dateDelivrance)}</td>
                    <td className="p-3">{dateFr(p.dateExpiration)}</td>
                    <td className="p-3"><span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${BADGE[p.statut].classes}`}>{BADGE[p.statut].texte(p.joursRestants)}</span></td>
                    <td className="flex justify-end gap-1 p-3">
                      {p.aUnFichier && <button type="button" onClick={() => ouvrirPdf(p.id)} title="Voir le PDF" className="rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-tk-accent"><FileText className="h-4 w-4" /></button>}
                      <button type="button" onClick={() => supprimer(p)} title="Supprimer" className="rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Ajout d'une pièce */}
          <form onSubmit={ajouter} className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:grid-cols-2 lg:grid-cols-3">
            <p className="font-semibold sm:col-span-2 lg:col-span-3">Ajouter une pièce</p>
            <label className="text-sm text-tk-muted">Type
              <select className={`${champ} mt-1`} value={form.typePiece} onChange={(e) => setForm({ ...form, typePiece: e.target.value })}>
                {TYPES_PIECE.map((t) => <option key={t} value={t}>{LIBELLES_PIECE[t]}</option>)}
              </select>
            </label>
            <label className="text-sm text-tk-muted">N° attestation
              <input className={`${champ} mt-1`} value={form.numeroAttestation} onChange={(e) => setForm({ ...form, numeroAttestation: e.target.value })} />
            </label>
            <label className="text-sm text-tk-muted">Date de délivrance
              <input type="date" className={`${champ} mt-1`} value={form.dateDelivrance} onChange={(e) => setForm({ ...form, dateDelivrance: e.target.value })} />
            </label>
            <label className="text-sm text-tk-muted">Date d'expiration
              <input type="date" required className={`${champ} mt-1`} value={form.dateExpiration} onChange={(e) => setForm({ ...form, dateExpiration: e.target.value })} />
            </label>
            <label className="text-sm text-tk-muted sm:col-span-2">Scan PDF (facultatif, 10 Mo maximum)
              <input key={cleFichier} type="file" accept="application/pdf,.pdf" className={`${champ} mt-1 file:mr-3 file:rounded-md file:border-0 file:bg-tk-accent file:px-3 file:py-1 file:text-white`}
                onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
            </label>
            <div className="sm:col-span-2 lg:col-span-3">
              <button type="submit" disabled={enCours} className={bouton}>
                {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Ajouter la pièce
              </button>
            </div>
          </form>
        </>
      )}

      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </div>
  );
}
