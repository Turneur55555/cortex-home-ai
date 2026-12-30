/** L'avis en deux ou trois phrases, sans réseau : le repli de l'avis plus complet demandé à l'IA. */

import type { ComparisonReport, MuscleContribution, MuscleRole } from "./types";

const withArticle = ({ id, label }: MuscleContribution) =>
  `${id === "dos" ? "le" : "les"} ${label.toLowerCase()}`;

const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} et ${words.at(-1)}`;

export function writeNarrative({
  isGenericModel,
  muscles,
  comparison,
}: {
  isGenericModel: boolean;
  muscles: readonly MuscleContribution[];
  comparison: ComparisonReport;
}): string {
  const worked = (role: MuscleRole) =>
    listed(muscles.filter((muscle) => muscle.role === role).map(withArticle));
  const main = worked("primary");
  const help = worked("secondary");
  const about =
    isGenericModel || !main
      ? "L'app ne connaît pas encore cet exercice : l'avis part de tes séances."
      : `Il fait travailler ${main}${help && `, puis ${help}`}.`;
  return `${about} ${comparison.explanation}`;
}
