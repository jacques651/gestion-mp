// Partie 5 — Formulaire de génération de la lettre de soumission
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { FileSignature, Loader2, Download } from 'lucide-react';
import type { LettreData } from '@domain/entities';
import { calculerTTC } from '@domain/rules/fiscalite.rules';
import { nombreEnLettres, formaterMontant } from '@domain/utils/nombreEnLettres';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { genererLettre } from '@frontend/features/lettres/lettres.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent read-only:opacity-80';
const aujourdhui = () => new Date().toISOString().slice(0, 10);

const EXEMPLE: LettreData = {
  entrepriseNom: 'BURKINA TECH SARL',
  entrepriseIfu: '00012345A',
  entrepriseAdresse: 'Ouagadougou, Burkina Faso',
  entrepriseTelephone: '+226 25 00 00 00',
  autoriteContractante: 'Ministère de la Santé',
  numeroDao: 'AOO N°2026-042',
  objetMarche: 'Fourniture de matériel informatique',
  montantHT: 2_500_000,
  regime: 'RNI',
  estFinancementExterieur: false,
  montantCaution: 500_000,
  banqueCaution: 'Coris Bank',
  validiteJours: 90,
  dateDepot: aujourdhui(),
  lieu: 'Ouagadougou',
  signataireNom: 'K. KORGO',
  signataireQualite: 'Directeur Général',
};

function Champ({ libelle, children, large }: { libelle: string; children: ReactNode; large?: boolean }) {
  return <label className={`text-sm text-tk-muted ${large ? 'sm:col-span-2' : ''}`}>{libelle}<div className="mt-1">{children}</div></label>;
}

export function LettreForm() {
  const [d, setD] = useState<LettreData>(EXEMPLE);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const maj = <K extends keyof LettreData>(k: K, v: LettreData[K]) => setD((p) => ({ ...p, [k]: v }));
  const texte = (k: keyof LettreData) => ({ value: String(d[k] ?? ''), onChange: (e: { target: { value: string } }) => maj(k, e.target.value as never) });
  const nombre = (k: 'montantHT' | 'montantCaution' | 'validiteJours') => ({
    type: 'number', min: 0, value: Number.isFinite(d[k]) ? d[k] : '',
    onChange: (e: { target: { value: string } }) => maj(k, e.target.value === '' ? NaN : Number(e.target.value)),
  });

  // TTC calculé par la règle métier partagée (TVA 18 % en RNI, 0 en CSI ou financement extérieur)
  const ttc = useMemo(() => calculerTTC(d.montantHT, d.regime, d.estFinancementExterieur), [d.montantHT, d.regime, d.estFinancementExterieur]);
  const ttcLettres = Number.isFinite(ttc) && ttc > 0 ? `${nombreEnLettres(ttc)} francs CFA` : '';

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      await genererLettre(d);
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="max-w-4xl">
      <PageBanner titre="Lettre de Soumission" description="Partie 5 du manuel : lettre officielle avec montant en chiffres et en lettres"
        icone={<FileSignature className="h-5 w-5" />} />

      <form onSubmit={soumettre} className="space-y-6">
        <fieldset className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:grid-cols-2">
          <legend className="px-1 font-semibold">Entreprise</legend>
          <Champ libelle="Nom de l'entreprise"><input required className={champ} {...texte('entrepriseNom')} /></Champ>
          <Champ libelle="IFU"><input required className={champ} {...texte('entrepriseIfu')} /></Champ>
          <Champ libelle="Adresse"><input className={champ} {...texte('entrepriseAdresse')} /></Champ>
          <Champ libelle="Téléphone"><input className={champ} {...texte('entrepriseTelephone')} /></Champ>
          <Champ libelle="Régime d'imposition">
            <select className={champ} value={d.regime} onChange={(e) => maj('regime', e.target.value as LettreData['regime'])}>
              <option value="RNI">RNI (TVA 18 %)</option>
              <option value="CSI">CSI (sans TVA)</option>
            </select>
          </Champ>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-tk-muted">
            <input type="checkbox" checked={d.estFinancementExterieur} onChange={(e) => maj('estFinancementExterieur', e.target.checked)} />
            Financement extérieur (exonération de TVA)
          </label>
        </fieldset>

        <fieldset className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:grid-cols-2">
          <legend className="px-1 font-semibold">Marché</legend>
          <Champ libelle="Autorité contractante"><input required className={champ} {...texte('autoriteContractante')} /></Champ>
          <Champ libelle="Numéro du DAO"><input required className={champ} {...texte('numeroDao')} /></Champ>
          <Champ libelle="Objet du marché" large><input required className={champ} {...texte('objetMarche')} /></Champ>
          <Champ libelle="Montant HT (FCFA)"><input required className={champ} {...nombre('montantHT')} /></Champ>
          <Champ libelle="Montant TTC (FCFA)"><input readOnly className={champ} value={Number.isFinite(ttc) ? formaterMontant(ttc) : ''} /></Champ>
          <Champ libelle="Montant TTC en lettres" large><input readOnly className={champ} value={ttcLettres} /></Champ>
        </fieldset>

        <fieldset className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:grid-cols-2">
          <legend className="px-1 font-semibold">Caution, validité et signature</legend>
          <Champ libelle="Montant de la caution (FCFA)"><input className={champ} {...nombre('montantCaution')} /></Champ>
          <Champ libelle="Banque / Assurance"><input className={champ} {...texte('banqueCaution')} /></Champ>
          <Champ libelle="Validité de l'offre (jours)"><input required className={champ} {...nombre('validiteJours')} /></Champ>
          <Champ libelle="Date de dépôt"><input type="date" required className={champ} {...texte('dateDepot')} /></Champ>
          <Champ libelle="Lieu"><input className={champ} {...texte('lieu')} /></Champ>
          <Champ libelle="Nom du signataire"><input required className={champ} {...texte('signataireNom')} /></Champ>
          <Champ libelle="Qualité du signataire" large><input className={champ} {...texte('signataireQualite')} /></Champ>
        </fieldset>

        <p className="text-sm text-tk-muted">En cas de discordance, le montant en lettres prévaut sur le montant en chiffres.</p>
        {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}

        <button type="submit" disabled={enCours}
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2.5 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {enCours ? 'Génération…' : 'Générer la lettre PDF'}
        </button>
      </form>
    </div>
  );
}
