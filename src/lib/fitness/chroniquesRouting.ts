/**
 * Le contrat de navigation des Chroniques (E20) : quoi faire de l'URL quand on change de semaine, qu'on
 * ouvre ou referme une séance.
 *
 * Logique PURE (zéro React, zéro routeur) : la route (`routes/_authenticated/chroniques.tsx`) fournit
 * les trois effets (`setSearch`, `canGoBack`, `goBack`) ; ce module décide lequel appeler. Séparé de la
 * route pour que ces choix — qui font la différence entre un retour arrière qui ferme une séance et un
 * retour arrière qui éjecte des Chroniques — se testent sans navigateur.
 */

import { z } from "zod";

/**
 * `?semaine=` (un lundi), `?vue=tout` et `?seance=`. Une valeur invalide est IGNORÉE plutôt que de casser
 * la page : un lien périmé ou tapé à la main ne doit jamais donner un écran vide. `module` est l'ancien
 * paramètre (Légendes, Forge, Progression) : la route le redirige.
 */
export const chroniquesSearchSchema = z.object({
  semaine: z.string().min(1).optional().catch(undefined),
  vue: z.literal("tout").optional().catch(undefined),
  seance: z.string().min(1).optional().catch(undefined),
  module: z.string().optional().catch(undefined),
});

export type ChroniquesSearch = z.infer<typeof chroniquesSearchSchema>;

/** Ce que `SeancesTab` reçoit : l'état des Chroniques vit dans l'URL, jamais dans un état local. */
export interface ChroniquesRouting {
  /** La semaine demandée, brute : `resolveWeek` (`weekBoard.ts`) tranche si elle existe. */
  week: string | undefined;
  /** Vrai : tout depuis le départ, au lieu d'une semaine. */
  overall: boolean;
  onWeekChange: (weekStart: string) => void;
  onOverallChange: (overall: boolean) => void;
  /** La séance ouverte (`?seance=`), s'il y en a une. */
  sessionId: string | undefined;
  /**
   * Ouvre une séance. `push` ajoute une entrée d'historique (le retour arrière du navigateur la
   * referme) ; `replace` la remplace (précédente / suivante).
   */
  onSessionOpen: (workoutId: string, mode: "push" | "replace") => void;
  /**
   * La referme. Revient en arrière quand l'écran a été atteint depuis les Chroniques ; sinon (lien
   * direct, rechargement) remplace l'URL — jamais de sortie surprise de l'application.
   * `replace: true` force le remplacement (séance supprimée ou introuvable).
   */
  onSessionClose: (options?: { replace?: boolean }) => void;
}

export interface ChroniquesRoutingDeps {
  search: ChroniquesSearch;
  /** Applique un correctif à l'URL. `replace` remplace l'entrée d'historique courante au lieu d'en ajouter une. */
  setSearch: (patch: Partial<ChroniquesSearch>, options: { replace: boolean }) => void;
  /** Y a-t-il une entrée d'historique précédente DANS l'application ? */
  canGoBack: () => boolean;
  goBack: () => void;
}

export function createChroniquesRouting(deps: ChroniquesRoutingDeps): ChroniquesRouting {
  const { search, setSearch, canGoBack, goBack } = deps;
  return {
    week: search.semaine,
    overall: search.vue === "tout",
    // Glisser le doigt sur les barres traverse vingt semaines : chaque pas remplace l'entrée
    // d'historique, le retour arrière ne doit pas les rejouer une à une.
    onWeekChange: (semaine) => setSearch({ semaine, vue: undefined }, { replace: true }),
    onOverallChange: (overall) =>
      setSearch({ vue: overall ? "tout" : undefined }, { replace: true }),
    sessionId: search.seance,
    onSessionOpen: (workoutId, mode) =>
      setSearch({ seance: workoutId }, { replace: mode === "replace" }),
    onSessionClose: (options) => {
      if (!options?.replace && canGoBack()) {
        goBack();
        return;
      }
      setSearch({ seance: undefined }, { replace: true });
    },
  };
}
