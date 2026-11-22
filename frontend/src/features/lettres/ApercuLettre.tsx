// Partie 5 du manuel · Aperçu à l'écran de la lettre de soumission, même texte et même ordre que le PDF
import type { LettrePartie5 } from '@domain/utils/lettrePartie5';

/** Feuille A4 simulée : fond blanc et texte foncé dans les deux thèmes, comme le document imprimé. */
export function ApercuLettre({ lettre }: { lettre: LettrePartie5 }) {
  const [nom, ...coordonnees] = lettre.entete;
  const [titreSignature, identite, cachet] = lettre.signature;
  return (
    <article aria-label="Aperçu de la lettre de soumission"
      className="mx-auto w-full max-w-[42rem] rounded-md border border-slate-300 bg-white p-6 text-[13px] leading-relaxed text-slate-900 shadow-sm sm:p-10">
      {/* Papier en-tête */}
      <header className="border-b-2 border-teal-700 pb-2">
        <p className="text-base font-bold uppercase">{nom.valeur}</p>
        {coordonnees.map((c) => <p key={c.libelle} className="text-xs"><strong>{c.libelle} : </strong>{c.valeur}</p>)}
      </header>
      {/* Destinataire et date */}
      <div className="mt-4 space-y-0.5">
        {lettre.destinataire.map((d) => <p key={d.libelle}><strong>{d.libelle} : </strong>{d.valeur}</p>)}
      </div>
      <p className="mt-4 text-justify"><strong>Objet : </strong>{lettre.objet.replace(/^Objet : /, '')}</p>
      <p className="mt-4">{lettre.appel}</p>
      {/* Les 6 points du modèle ; point 2 : sous-lignes en retrait */}
      {lettre.points.map((p) => {
        const [premiere, ...sousLignes] = p.split('\n');
        return (
          <div key={premiere.slice(0, 12)} className="mt-2.5">
            <p className="text-justify">{premiere}</p>
            {sousLignes.map((sl) => <p key={sl} className="pl-4">{sl.trim()}</p>)}
          </div>
        );
      })}
      <p className="mt-4 text-justify">{lettre.formuleFinale}</p>
      <p className="mt-4">{lettre.faitA}</p>
      <div className="mt-4">
        <p className="font-bold">{titreSignature}</p>
        <p>{identite}</p>
        <p className="mt-1 text-xs text-slate-500">{cachet}</p>
      </div>
    </article>
  );
}
