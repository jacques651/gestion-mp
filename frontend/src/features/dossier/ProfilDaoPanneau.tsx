// Profil du DAO : ce que le DAO impose au dossier (garanties, copies, enveloppe, agrément, personnel clé, matériel, formulaires),
// avec la clause d'origine et l'état de lecture. L'utilisateur corrige puis valide : le profil est alors figé pour ce dossier.
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Library, Loader2, ShieldCheck } from 'lucide-react';
import type { ProfilDao, StatutChamp } from '@domain/utils/profil-dao';
import { formaterMontant } from '@domain/utils/nombreEnLettres';

export interface Comparaison { reference: string; ajoutes: string[]; retires: string[] }
const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-2 py-1.5 text-sm text-tk-text outline-none focus:border-tk-accent';
const STATUT: Record<StatutChamp, { libelle: string; classe: string; Icone: typeof CheckCircle2 }> = {
  TROUVE: { libelle: 'Trouvé', classe: 'text-emerald-600 dark:text-emerald-300', Icone: CheckCircle2 },
  A_VERIFIER: { libelle: 'À vérifier', classe: 'text-orange-600 dark:text-orange-300', Icone: AlertTriangle },
  ABSENT: { libelle: 'Non trouvé', classe: 'text-tk-muted', Icone: CircleDashed },
};

function Ligne({ titre, statut, source, children }: { titre: string; statut: StatutChamp; source: string | null; children: React.ReactNode }) {
  const S = STATUT[statut];
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-tk-border py-2.5 last:border-0 md:grid-cols-[14rem_minmax(0,1fr)_9rem]">
      <p className="text-sm font-semibold">{titre}</p>
      <div className="min-w-0 text-sm">{children}</div>
      <p className={`flex items-center gap-1 text-xs ${S.classe}`}><S.Icone className="h-3.5 w-3.5" /> {S.libelle}{source ? ` · ${source}` : ''}</p>
    </div>
  );
}

export function ProfilDaoPanneau({ profil, comparaison, onEnregistrer }: { profil: ProfilDao; comparaison: Comparaison | null; onEnregistrer: (d: Record<string, unknown>) => Promise<void> }) {
  const [f, setF] = useState({ copies: '', mention: '', depot: '', agrement: '', validite: '' });
  const [enCours, setEnCours] = useState(false);
  useEffect(() => setF({ copies: profil.copies.valeur?.toString() ?? '', mention: profil.mentionEnveloppe.valeur ?? '', depot: profil.adresseDepot.valeur ?? '',
    agrement: profil.agrement.valeur ?? '', validite: profil.validiteJours.valeur?.toString() ?? '' }), [profil]);
  const envoyer = async (valide?: boolean) => {
    setEnCours(true);
    try {
      await onEnregistrer({ copies: f.copies ? Number(f.copies) : null, mentionEnveloppe: f.mention || null, adresseDepot: f.depot || null, agrement: f.agrement || null,
        validiteJours: f.validite ? Number(f.validite) : null, ...(valide === undefined ? {} : { valide }) });
    } finally { setEnCours(false); }
  };
  const lecture = profil.valide;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex flex-1 items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-tk-accent" /> Profil du DAO</p>
        {lecture ? <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Validé · figé pour ce dossier</span>
          : <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-xs font-semibold text-orange-700 dark:text-orange-300">À vérifier puis valider</span>}
      </div>
      <p className="text-sm text-tk-muted">Lu dans le DAO, avec la clause d’origine. Il remplit les postes exigés, le matériel exigé et le montant de la garantie, donne leurs colonnes aux formulaires et la mention de l’enveloppe à la page de garde.</p>
      <div className="rounded-lg border border-tk-border px-3">
        <Ligne titre="Garantie de soumission" statut={profil.garanties.statut} source={profil.garanties.source}>
          {profil.garanties.valeur.length ? profil.garanties.valeur.map((g) => `${g.lot} : ${formaterMontant(g.montant)} F CFA`).join(' · ') : '·'}
          {profil.formeGarantie.valeur && <span className="block text-xs text-tk-muted">{profil.formeGarantie.valeur}</span>}
        </Ligne>
        <Ligne titre="Nombre de copies" statut={profil.copies.statut} source={profil.copies.source}>
          <input aria-label="Nombre de copies" type="number" min={0} max={10} disabled={lecture} className={`${champ} max-w-[6rem]`} value={f.copies} onChange={(e) => setF({ ...f, copies: e.target.value })} />
        </Ligne>
        <Ligne titre="Mention de l’enveloppe" statut={profil.mentionEnveloppe.statut} source={profil.mentionEnveloppe.source}>
          <textarea aria-label="Mention de l’enveloppe" rows={2} disabled={lecture} className={champ} value={f.mention} onChange={(e) => setF({ ...f, mention: e.target.value })} />
        </Ligne>
        <Ligne titre="Adresse de dépôt" statut={profil.adresseDepot.statut} source={profil.adresseDepot.source}>
          <textarea aria-label="Adresse de dépôt" rows={2} disabled={lecture} className={champ} value={f.depot} onChange={(e) => setF({ ...f, depot: e.target.value })} />
        </Ligne>
        <Ligne titre="Validité de l’offre (jours)" statut={profil.validiteJours.statut} source={profil.validiteJours.source}>
          <input aria-label="Validité de l’offre" type="number" min={0} disabled={lecture} className={`${champ} max-w-[6rem]`} value={f.validite} onChange={(e) => setF({ ...f, validite: e.target.value })} />
        </Ligne>
        <Ligne titre="Agrément technique" statut={profil.agrement.statut} source={profil.agrement.source}>
          <input aria-label="Agrément technique" disabled={lecture} className={`${champ} max-w-[12rem]`} value={f.agrement} onChange={(e) => setF({ ...f, agrement: e.target.value })} />
        </Ligne>
        <Ligne titre="Visite de site" statut={profil.visiteSite.statut} source={profil.visiteSite.source}><span className="text-xs">{profil.visiteSite.valeur ?? '·'}</span></Ligne>
        <Ligne titre="Personnel clé" statut={profil.personnel.statut} source={profil.personnel.source}>
          {profil.personnel.valeur.length ? <ul className="list-disc pl-4 text-xs">{profil.personnel.valeur.map((p, i) => <li key={i}><b>{p.poste}</b> ({p.nombre}) : {p.qualification}{p.experienceAnnees ? ` · ${p.experienceAnnees} ans` : ''}{p.similaires ? ` · ${p.similaires} similaires` : ''}</li>)}</ul> : '·'}
        </Ligne>
        <Ligne titre="Matériel minimum" statut={profil.materiel.statut} source={profil.materiel.source}>
          {profil.materiel.valeur.length ? <ul className="list-disc pl-4 text-xs">{profil.materiel.valeur.map((m, i) => <li key={i}>{m.designation} : {m.nombre}</li>)}</ul> : '·'}
        </Ligne>
        <Ligne titre="Modèles repris du DAO" statut={Object.keys(profil.modeles ?? {}).length ? 'TROUVE' : 'ABSENT'} source="Section III">
          {Object.keys(profil.modeles ?? {}).length ? <ul className="list-disc pl-4 text-xs">{Object.entries(profil.modeles ?? {}).map(([k, t]) => <li key={k}>{t.split('\n')[0]}</li>)}</ul>
            : 'Aucun : ces formulaires suivront le DAO type (à vérifier)'}
          <span className="mt-1 block text-xs text-tk-muted">Ces formulaires sont imprimés mot pour mot ; seuls les champs entre crochets sont remplis.</span>
        </Ligne>
        <Ligne titre="Formulaires-tableaux" statut={profil.formulaires.statut} source={profil.formulaires.source}>
          {profil.formulaires.valeur.length ? <ul className="list-disc pl-4 text-xs">{profil.formulaires.valeur.map((x) => <li key={x.code}>{x.titre} · {x.colonnes.length} colonnes</li>)}</ul> : 'Colonnes du DAO type'}
        </Ligne>
      </div>
      {comparaison && (comparaison.ajoutes.length > 0 || comparaison.retires.length > 0) && (
        <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 text-sm">
          <p className="mb-1 flex items-center gap-2 font-semibold"><Library className="h-4 w-4" /> Différences avec le modèle déjà rencontré : {comparaison.reference}</p>
          {comparaison.ajoutes.length > 0 && <p>Nouveaux formulaires : {comparaison.ajoutes.join(', ')}</p>}
          {comparaison.retires.length > 0 && <p>Formulaires absents de ce DAO : {comparaison.retires.join(', ')}</p>}
        </div>
      )}
      {comparaison && !comparaison.ajoutes.length && !comparaison.retires.length && <p className="flex items-center gap-2 text-xs text-tk-muted"><Library className="h-3.5 w-3.5" /> Même modèle de formulaires que {comparaison.reference}.</p>}
      <div className="flex flex-wrap gap-2">
        {!lecture && <button type="button" disabled={enCours} onClick={() => void envoyer()} className="rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-60">Enregistrer les corrections</button>}
        <button type="button" disabled={enCours} onClick={() => void envoyer(!lecture)} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 ${lecture ? 'border border-tk-border' : 'bg-tk-accent text-white'}`}>
          {enCours && <Loader2 className="h-4 w-4 animate-spin" />} {lecture ? 'Rouvrir pour corriger' : 'Valider le profil'}</button>
      </div>
    </div>
  );
}
