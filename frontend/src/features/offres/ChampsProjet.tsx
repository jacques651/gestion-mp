// Projet · Type de procédure (ODS, CR, AMI, DPX, AO, autre) et nature du marché, choisis à la création du dossier.
import { useEffect, useState } from 'react';
// Ils déterminent les pièces exigées dans la checklist et le dossier final.
import { LIBELLES_NATURE, LIBELLES_PROCEDURE, NATURES_MARCHE, TYPES_PROCEDURE } from '@domain/rules/procedure.rules';

export interface ValeursProjet { typeProcedure: string; procedureAutre: string; natureMarche: string }
export const PROJET_VIDE: ValeursProjet = { typeProcedure: '', procedureAutre: '', natureMarche: '' };

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

/** Valeurs à envoyer à l'API (vide = non précisé). */
export const versApiProjet = (v: ValeursProjet) => ({
  typeProcedure: v.typeProcedure || null,
  procedureAutre: v.typeProcedure === 'AUTRE' ? v.procedureAutre.trim() || null : null,
  natureMarche: v.natureMarche || null,
});

export function ChampsProjet({ valeurs, onChange, className = '' }: { valeurs: ValeursProjet; onChange: (v: ValeursProjet) => void; className?: string }) {
  const maj = (k: keyof ValeursProjet) => (e: { target: { value: string } }) => onChange({ ...valeurs, [k]: e.target.value });
  return (
    <fieldset className={`grid grid-cols-1 gap-4 rounded-lg border border-tk-border p-4 md:grid-cols-3 ${className}`}>
      <legend className="px-1 text-sm font-semibold">Type de projet</legend>
      <div className="text-sm text-tk-muted">
        <span id="projet-procedure">Type de procédure</span>
        <select aria-labelledby="projet-procedure" className={`${champ} mt-1`} value={valeurs.typeProcedure} onChange={maj('typeProcedure')}>
          <option value="">À préciser</option>
          {TYPES_PROCEDURE.map((t) => <option key={t} value={t}>{LIBELLES_PROCEDURE[t]}</option>)}
        </select>
      </div>
      {valeurs.typeProcedure === 'AUTRE' && (
        <div className="text-sm text-tk-muted">
          <span id="projet-autre">Nom de la procédure</span>
          <input aria-labelledby="projet-autre" maxLength={100} className={`${champ} mt-1`} placeholder="Ex. : Entente directe" value={valeurs.procedureAutre} onChange={maj('procedureAutre')} />
        </div>
      )}
      <div className="text-sm text-tk-muted">
        <span id="projet-nature">Nature du marché</span>
        <select aria-labelledby="projet-nature" className={`${champ} mt-1`} value={valeurs.natureMarche} onChange={maj('natureMarche')}>
          <option value="">Déduite de l’objet</option>
          {NATURES_MARCHE.map((n) => <option key={n} value={n}>{LIBELLES_NATURE[n]}</option>)}
        </select>
      </div>
      <p className="text-xs text-tk-muted md:col-span-3">Ces choix fixent les pièces exigées du dossier (une AMI n’a pas d’offre financière ; des fournitures demandent fiches techniques, pro forma et liste de livraison).</p>
    </fieldset>
  );
}

/** Détail marché · type de projet modifiable : les listes s'enregistrent aussitôt, le nom « Autre » en quittant le champ. */
export function ProjetMarche({ marche, enregistrer }: {
  marche: { typeProcedure?: string | null; procedureAutre?: string | null; natureMarche?: string | null };
  enregistrer: (d: ReturnType<typeof versApiProjet>) => Promise<void>;
}) {
  const [v, setV] = useState<ValeursProjet>({ typeProcedure: marche.typeProcedure ?? '', procedureAutre: marche.procedureAutre ?? '', natureMarche: marche.natureMarche ?? '' });
  useEffect(() => setV({ typeProcedure: marche.typeProcedure ?? '', procedureAutre: marche.procedureAutre ?? '', natureMarche: marche.natureMarche ?? '' }),
    [marche.typeProcedure, marche.procedureAutre, marche.natureMarche]);
  const changer = (n: ValeursProjet) => {
    setV(n);
    if (n.typeProcedure !== v.typeProcedure || n.natureMarche !== v.natureMarche) void enregistrer(versApiProjet(n)).catch(() => undefined);
  };
  const quitter = () => { if (v.typeProcedure === 'AUTRE' && v.procedureAutre.trim() !== (marche.procedureAutre ?? '')) void enregistrer(versApiProjet(v)).catch(() => undefined); };
  return <div onBlur={quitter}><ChampsProjet valeurs={v} onChange={changer} className="bg-tk-card" /></div>;
}

/** Choix venu de « Créer un nouveau projet » (?procedure=DPX&nature=TRAVAUX&autre=…). */
export function lireProjetAdresse(q: URLSearchParams): ValeursProjet {
  const procedure = q.get('procedure') ?? '';
  const nature = q.get('nature') ?? '';
  return {
    typeProcedure: (TYPES_PROCEDURE as readonly string[]).includes(procedure) ? procedure : '',
    procedureAutre: procedure === 'AUTRE' ? (q.get('autre') ?? '').slice(0, 100) : '',
    natureMarche: (NATURES_MARCHE as string[]).includes(nature) ? nature : '',
  };
}

/** Dossier · DAO obligatoire à la saisie manuelle : chaque dossier repose sur son DAO (PDF ou Word). */
export function ChampDao({ fichier, onChange, className = '' }: { fichier: File | null; onChange: (f: File | null) => void; className?: string }) {
  return (
    <div className={`text-sm text-tk-muted ${className}`}>
      <span id="champ-dao">DAO du dossier (PDF ou Word, obligatoire)</span>
      <input aria-labelledby="champ-dao" type="file" accept=".pdf,.docx" required
        className="mt-1 w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text file:mr-3 file:rounded-md file:border-0 file:bg-tk-accent file:px-3 file:py-1 file:text-white"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
      {fichier && <span className="mt-1 block text-xs">{fichier.name}</span>}
    </div>
  );
}
