// Partie 6 · Import DAO : lot soumissionné, enveloppe prévisionnelle, source de financement, mercuriale ou prix libres
import type { LotDao } from '@domain/entities';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { nettoyerTexte } from '@domain/utils/texte';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

interface Props {
  lots: LotDao[];
  lotChoisi: number | null;
  onLot: (numero: number) => void;
  previsionnel: string;
  source: string;
  /** Planning · délai d'exécution (jours) */
  delai?: string;
  utiliserMercuriale: boolean;
  onChange: (c: Partial<{ previsionnel: string; source: string; utiliserMercuriale: boolean; delai: string }>) => void;
}

export function ParametresLot({ lots, lotChoisi, onLot, previsionnel, source, utiliserMercuriale, onChange, delai }: Props) {
  return (
    <fieldset className="grid w-full grid-cols-1 gap-6 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-2">
      <legend className="px-1 font-semibold">Lot et prix</legend>
      {/* Plusieurs lots : chacun a son enveloppe, sa caution et son DQE */}
      {lots.length > 1 && (
        <label className="text-sm text-tk-muted md:col-span-2">Lot soumissionné
          <select className={`${champ} mt-1`} value={lotChoisi ?? ''} onChange={(e) => onLot(Number(e.target.value))}>
            {lots.map((l) => (
              <option key={l.numero} value={l.numero}>
                Lot {l.numero}{l.intitule ? ` · ${nettoyerTexte(l.intitule)}` : ''}{l.montantHT ? ` · ${formaterMontant(l.montantHT)} F HT` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="text-sm text-tk-muted">Montant prévisionnel HT (FCFA)
        <input inputMode="numeric" className={`${champ} mt-1`} value={previsionnel} onChange={(e) => onChange({ previsionnel: e.target.value })} /></label>
      <label className="text-sm text-tk-muted">Source de financement
        <input className={`${champ} mt-1`} maxLength={255} value={source} onChange={(e) => onChange({ source: e.target.value })} /></label>
      <label className="text-sm text-tk-muted">Délai d’exécution (jours, planning)
        <input type="number" min={1} className={`${champ} mt-1`} value={delai ?? ''} onChange={(e) => onChange({ delai: e.target.value })} /></label>
      <label className="flex items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" checked={utiliserMercuriale} onChange={(e) => onChange({ utiliserMercuriale: e.target.checked })} />
        Utiliser la mercuriale (décoché : prix libres, sans alerte)
      </label>
    </fieldset>
  );
}
