// Partie 5 du manuel · Lettre de soumission d'un dossier : UNIQUEMENT au modèle du DAO du dossier.
// Le texte du DAO est repris mot pour mot (alinéas a), b)…) ; seuls les champs entre crochets sont renseignés.
// Aucune lettre rédigée par l'application : sans DAO ni modèle, la page demande de joindre le DAO ou de coller sa lettre.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileSignature, Loader2 } from 'lucide-react';
import type { EntrepriseDetail } from '@domain/entities';
import { uneLigne } from '@domain/utils/texte';
import { LettreConformeDao } from '@frontend/features/lettres/LettreConformeDao';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { getMarche, type DetailMarche } from '@frontend/features/marches/marches.api';

type Props = { donneesInitiales?: { detail: DetailMarche; entreprise: EntrepriseDetail } };

export function LettreMarchePage({ donneesInitiales }: Props) {
  const id = Number(useParams().id);
  const [detail, setDetail] = useState<DetailMarche | null>(donneesInitiales?.detail ?? null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  useEffect(() => { if (!donneesInitiales) getMarche(id).then(setDetail).catch(setErreurChargement); }, [id, donneesInitiales]);
  const m = detail?.marche;
  return (
    <div className="max-w-7xl space-y-6">
      <PageBanner titre="Lettre de soumission" description={m ? `${uneLigne(m.numeroDao)} · ${uneLigne(m.objetMarche)}` : 'Au modèle du DAO du dossier'}
        icone={<FileSignature className="h-5 w-5" />} />
      {m && <Link to={`/marches/${id}`} className="text-sm font-semibold text-tk-accent hover:underline">← Retour au dossier</Link>}
      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} />}
      {!detail && erreurChargement == null && <p className="flex items-center gap-2 text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}
      {detail && <LettreConformeDao marcheId={id} numeroDao={detail.marche.numeroDao} />}
    </div>
  );
}
