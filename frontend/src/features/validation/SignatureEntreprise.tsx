// Lot 3 · Signature électronique simple : image de la signature et du cachet, apposées automatiquement
// sur les documents générés du dossier final (produit après validation).
import { useCallback, useEffect, useState } from 'react';
import { PenTool, Stamp, Trash2, Upload } from 'lucide-react';
import { lireJson } from '@frontend/lib/http';

type TypeSignature = 'signature' | 'cachet';
const LIB: Record<TypeSignature, { titre: string; aide: string; Icone: typeof Stamp }> = {
  signature: { titre: 'Signature du signataire', aide: 'Signez sur une feuille blanche, scannez ou photographiez, puis recadrez. PNG à fond transparent conseillé.', Icone: PenTool },
  cachet: { titre: 'Cachet de l’entreprise', aide: 'Image du cachet (rond ou rectangulaire), sur fond blanc ou transparent.', Icone: Stamp },
};

export function SignatureEntreprise() {
  const [images, setImages] = useState<Record<TypeSignature, string | null>>({ signature: null, cachet: null });
  const [erreur, setErreur] = useState<string | null>(null);
  const charger = useCallback(async () => {
    const etat = await lireJson<Record<TypeSignature, boolean>>(await fetch('/api/entreprise/signature'));
    const r: Record<TypeSignature, string | null> = { signature: null, cachet: null };
    for (const t of ['signature', 'cachet'] as const) if (etat[t]) r[t] = URL.createObjectURL(await (await fetch(`/api/entreprise/signature/${t}`)).blob());
    setImages(r);
  }, []);
  useEffect(() => { void charger().catch(() => undefined); }, [charger]);
  const envoyer = async (t: TypeSignature, f: File) => {
    setErreur(null);
    const d = new FormData(); d.append('image', f);
    try { await lireJson(await fetch(`/api/entreprise/signature/${t}`, { method: 'POST', body: d })); await charger(); } catch (e) { setErreur((e as Error).message); }
  };
  const retirer = async (t: TypeSignature) => { await fetch(`/api/entreprise/signature/${t}`, { method: 'DELETE' }); await charger(); };

  return (
    <div className="w-full rounded-xl border border-tk-border bg-tk-card p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><PenTool className="h-5 w-5 text-tk-accent" /> Signature électronique</h2>
      <p className="mb-4 text-sm text-tk-muted">Une fois le dossier validé, la signature et le cachet sont apposés automatiquement sur la lettre de soumission, les formulaires, les bordereaux et les documents générés du dossier final, avec la mention « Signé électroniquement par … le … ».</p>
      {erreur && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-300">{erreur}</p>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(['signature', 'cachet'] as const).map((t) => {
          const { titre, aide, Icone } = LIB[t];
          return (
            <div key={t} className="rounded-lg border border-tk-border p-4">
              <p className="mb-1 flex items-center gap-2 font-semibold"><Icone className="h-4 w-4 text-tk-accent" /> {titre}</p>
              <p className="mb-3 text-xs text-tk-muted">{aide}</p>
              <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-dashed border-tk-border bg-white">
                {images[t] ? <img src={images[t]!} alt={titre} className="max-h-24 max-w-full object-contain" /> : <span className="text-xs text-slate-500">Aucune image</span>}
              </div>
              <div className="flex gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-tk-accent px-3 py-1.5 text-sm font-semibold text-white"><Upload className="h-4 w-4" /> {images[t] ? 'Remplacer' : 'Déposer'}
                  <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void envoyer(t, f); }} /></label>
                {images[t] && <button type="button" onClick={() => void retirer(t)} className="inline-flex items-center gap-1 rounded-lg border border-tk-border px-3 py-1.5 text-sm text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /> Retirer</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
