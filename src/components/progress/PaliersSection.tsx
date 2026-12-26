import { KICKER, SOFT_TEXT } from "@/components/shared/noteStyles";
import {
  COURSES_PER_MARK,
  MAX_COURSE_MARKS,
  PALIERS,
  PLAYER_GROUP_NAMES,
  missingForPalier,
  type PlayerCardModel,
  type PlayerGroup,
  type PlayerStat,
} from "@/lib/fitness/rpg/playerCard";
import { cn } from "@/lib/utils";

/**
 * TES PALIERS, dépliés depuis Progrès : ce qui manque à chaque muscle, puis la règle. Nulle part
 * ailleurs : l'Accueil ne montre que la carte et ses jauges (choix de Nathan, 26/12/2026).
 */
export function PaliersSection({
  card,
  groups,
}: {
  card: PlayerCardModel;
  groups: readonly PlayerGroup[];
}) {
  return (
    <div>
      <ul>
        {groups.map((group) => (
          <Muscle key={group} name={PLAYER_GROUP_NAMES[group]} stat={card.stats[group]} />
        ))}
      </ul>

      <p className={cn(KICKER, "mt-4")}>Ce que demande chaque palier</p>
      <table className="mt-1.5 w-full text-[13.5px] tabular-nums">
        <thead className="text-xs text-[#a9a9b8]">
          <tr>
            <th className="py-1 text-left font-medium">Palier</th>
            <th className="py-1 text-right font-medium">Semaines</th>
            <th className="py-1 text-right font-medium">Marques battues</th>
          </tr>
        </thead>
        <tbody>
          {PALIERS.map((palier) => (
            <tr key={palier.at} className="border-t border-white/[0.07]">
              <td className="py-1.5 font-extrabold text-primary-glow">{palier.at}</td>
              <td className="py-1.5 text-right">{palier.weeks}</td>
              <td className="py-1.5 text-right">{palier.marks}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={cn(SOFT_TEXT, "mt-2.5")}>
        {COURSES_PER_MARK} cours valent 1 marque, {MAX_COURSE_MARKS} au maximum.
      </p>
    </div>
  );
}

function Muscle({ name, stat }: { name: string; stat: PlayerStat }) {
  const { palier } = stat;
  const missing = palier && missingForPalier(palier);
  return (
    <li className="border-t border-white/[0.07] py-2.5 first:border-t-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-bold">
          {name} <span className="font-extrabold tabular-nums text-primary-glow">{stat.value}</span>
        </span>
        <span
          className={cn("text-[13px] font-bold", missing ? "text-foreground" : "text-emerald-400")}
        >
          {!palier ? "tous passés" : (missing ?? "conditions remplies")}
        </span>
      </div>
      {palier && (
        <p className={cn(SOFT_TEXT, "mt-0.5")}>
          Palier {palier.at} : {palier.weeks} semaines sur {palier.weeksNeeded}, {palier.marks}{" "}
          {palier.marks > 1 ? "marques" : "marque"} sur {palier.marksNeeded}
        </p>
      )}
      {stat.locked && stat.reserve > 0 && (
        <p className="mt-0.5 text-[13px] text-primary-glow">
          {stat.reserve} {stat.reserve > 1 ? "points" : "point"} en réserve,{" "}
          {stat.reserve > 1 ? "versés" : "versé"} au passage du palier
        </p>
      )}
    </li>
  );
}
