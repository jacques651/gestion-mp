// Priorité 3 · Option d'import : lire aussi par OCR le texte des images contenues dans un DAO PDF natif
export function OptionImagesOcr({ valeur, onChange }: { valeur: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2 text-sm text-tk-muted">
      <input id="ocr-images" type="checkbox" checked={valeur} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <label htmlFor="ocr-images">Lire aussi le texte des images du DAO (OCR, PDF uniquement)</label>
        {' · '}plus lent ; nécessite le module OCR (GESTION_MP.bat option 3, ou Installer_OCR.bat à côté de l’exécutable).
      </span>
    </div>
  );
}
