/** Les envois du jour. Le dernier, tard, porte la journée presque entière. */
const TIMES = ["9:00", "12:00", "14:00", "20:00", "23:30"];

/** Une recherche dans Santé, et les deux champs qu'elle remplit : ceux que lit `receive-activity`. */
const SEARCHES = [
  { type: "Pas", field: "pas" },
  { type: "Fréquence cardiaque au repos", field: "pouls" },
  { type: "Variabilité de la fréquence cardiaque", field: "variabilite" },
];

/**
 * Le raccourci « Activité vers Icortex », décrit à l'app Raccourcis, comme celui des scans
 * (`scanShortcut.ts`). Trois jours à chaque envoi : Santé est fermé quand l'iPhone est verrouillé.
 */
export const activityShortcutPrompt = (address: string) =>
  `Crée un raccourci nommé « Activité vers Icortex ».

Il se lance tout seul tous les jours à ${TIMES.slice(0, -1).join(", ")} et ${TIMES.at(-1)}, soit ${TIMES.length} automatisations à heure fixe, exécutées immédiatement, sans confirmation ni notification.

${SEARCHES.map(
  ({ type }, i) =>
    `${i + 1}. Recherche les échantillons de Santé de type « ${type} » dont la date de début est dans les 3 derniers jours, groupés par jour, sans limite de nombre.`,
).join("\n\n")}

4. Obtiens le contenu de l'URL ${address} avec la méthode POST et un corps JSON. N'ajoute aucun en-tête. Le JSON a ${SEARCHES.length * 2} champs de type Texte :
${SEARCHES.map(
  ({ field }, i) =>
    `- ${field} : la valeur des échantillons de l'étape ${i + 1}\n- date_${field} : la date de début des échantillons de l'étape ${i + 1}`,
).join("\n")}

Si une recherche ne trouve rien, continue et laisse ses champs vides. N'affiche rien à la fin.`;
