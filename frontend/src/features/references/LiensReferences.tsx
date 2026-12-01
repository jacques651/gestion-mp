// Partie 8 et 10 · Accès aux références de l'entreprise depuis « Fiche de l’entreprise »
import { Link } from 'react-router-dom';
import { History, Truck } from 'lucide-react';

export function LiensReferences() {
  return (
    <section className="grid gap-3 sm:grid-cols-2">
      <Link to="/marches-similaires" className="flex items-center gap-3 rounded-xl border border-tk-border bg-tk-card p-4 hover:border-tk-accent">
        <History className="h-5 w-5 text-tk-accent" /><span><span className="block font-semibold">Marchés similaires</span><span className="text-sm text-tk-muted">Références jointes à l’enveloppe B</span></span>
      </Link>
      <Link to="/materiel" className="flex items-center gap-3 rounded-xl border border-tk-border bg-tk-card p-4 hover:border-tk-accent">
        <Truck className="h-5 w-5 text-tk-accent" /><span><span className="block font-semibold">Matériel</span><span className="text-sm text-tk-muted">Parc, factures, cartes grises, mises à disposition</span></span>
      </Link>
    </section>
  );
}
