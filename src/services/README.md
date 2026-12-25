# Services

Fonctions asynchrones pures (sans React) qui lisent ou écrivent dans Supabase pour un domaine, testables
sans rendu et partagées par plusieurs hooks. Un appel propre à un seul hook reste dans ce hook.

- `exerciseResolution.ts` : retrouve (ou crée) l'identité d'un exercice dans le référentiel.
- `foodCatalog.ts` : catalogue d'aliments et codes-barres ; `foodSuggestion.ts` : suggestions à la
  saisie.
- `profile.ts` : lecture et mise à jour du profil.

Fonctions serveur : `lib/callFunction.ts`. Écritures : `hooks/useUserMutation.ts`. Tables
disponibles hors ligne : `lib/offline/repository.ts`.
