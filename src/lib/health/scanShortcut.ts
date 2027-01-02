/**
 * Le raccourci « Scan vers Icortex », décrit à l'app Raccourcis : iOS 27 le construit à partir de ce texte
 * (« Décrire un raccourci »). L'adresse personnelle y est déjà, il n'y a rien à compléter.
 */
export const scanShortcutPrompt = (address: string) =>
  `Crée un raccourci nommé « Scan vers Icortex ».

Il s'affiche dans la feuille de partage et accepte les PDF et les fichiers. S'il ne reçoit rien, il me demande d'en choisir un dans Fichiers.

1. Obtiens le contenu de l'URL ${address} avec la méthode POST. Le corps de la requête est de type Fichier : c'est l'entrée du raccourci, telle quelle. N'ajoute aucun en-tête.

2. Affiche une notification avec le contenu de l'URL.`;
