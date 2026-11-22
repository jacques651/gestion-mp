// Textes EXACTS du manuel des marchés publics, repris mot pour mot (ne pas reformuler).

/** Partie 8.2 du manuel — Les 3 règles d'or du groupement d'entreprises. */
export const MANUEL_8_2 = {
  accord: {
    titre: "L'Accord de Groupement (Convention)",
    texte: "Vous devez obligatoirement joindre au dossier un acte notarié ou sous seing privé signé par tous les membres. Cet acte désigne le Mandataire unique habilité à signer l'offre et à engager le groupement.",
  },
  cumul: {
    titre: 'La règle du cumul',
    texte: 'Les capacités techniques et financières (chiffres d\'affaires, expériences similaires, matériel) des membres sont additionnées pour atteindre les seuils du DAO.',
  },
  pieces: {
    titre: 'Pièces administratives',
    texte: "Chaque entreprise membre du groupement doit obligatoirement fournir ses propres pièces administratives à jour (ASF, CNSS, ANPE, RCCM). L'absence d'une pièce pour un seul membre entraîne le rejet de tout le groupement.",
  },
} as const;

/** Partie 6.3 du manuel — Bénéfice, TVA et règle d'or de conformité. */
export const MANUEL_6_3 = {
  benefice: {
    titre: 'Bénéfice',
    texte: "Le gain net que l'entreprise souhaite réaliser (généralement entre 5% et 15% selon le secteur et la concurrence).",
  },
  tva: {
    titre: 'TVA',
    texte: 'Au Burkina Faso, le taux standard de la Taxe sur la Valeur Ajoutée est de 18%. Elle s\'applique sur le montant Hors Taxes (HT).',
  },
  regleOr: {
    titre: 'Règle d\'or de conformité',
    texte: 'Ne trichez jamais sur le montant global. Si vous appliquez un rabais pour être compétitif, appliquez-le de manière uniforme sur l\'ensemble du Détail Estimatif (DQE) afin que le calcul ligne par ligne reste mathématiquement exact.',
  },
} as const;
