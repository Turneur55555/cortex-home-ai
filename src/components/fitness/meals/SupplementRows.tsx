import { Link } from "@tanstack/react-router";
import { Check, ChevronRight } from "lucide-react";
import { useSupplements, useToggleSupplementLog } from "@/hooks/use-supplements";
import { FoodItem } from "./FoodItem";
import { RoundButton } from "./MealsCard";

/** « 3 g », « 2 gélules » : l'unité est un texte libre, saisi « G » ou « Gélules » ; « UI » reste « UI ». */
function doseOf({ dosage, unit }: { dosage: string | null; unit: string | null }): string {
  const isAcronym = unit != null && unit.length > 1 && unit === unit.toUpperCase();
  return [dosage, isAcronym ? unit : unit?.toLowerCase()].filter(Boolean).join(" ");
}

/** Les compléments du jour, à la suite des repas : un toucher pour cocher, le nom ouvre la gestion. */
export function SupplementRows({ date }: { date: string }) {
  const { data, isLoading } = useSupplements(date);
  const toggle = useToggleSupplementLog(date);
  if (isLoading) return null;
  const line = "flex h-12 items-center gap-3 border-t border-white/[0.08]";
  if (!data?.length) {
    return (
      <Link to="/supplements" className={`${line} text-sm font-semibold text-[#c3c3cf]`}>
        <span className="flex w-11 justify-center">
          <FoodItem drawing="complement" size={32} faded />
        </span>
        <span className="flex-1">Ajouter un complément</span>
        <ChevronRight aria-hidden className="mr-3 h-4 w-4 text-[#a9a9b8]" />
      </Link>
    );
  }
  return data.map((supplement) => (
    <div key={supplement.id} className={line}>
      <Link
        to="/supplements"
        className="flex h-full min-w-0 flex-1 items-center gap-3 text-sm font-semibold text-[#c3c3cf]"
      >
        <span className="flex w-11 shrink-0 justify-center">
          <FoodItem drawing="complement" size={32} faded={!supplement.taken} />
        </span>
        <span className="truncate">
          {[supplement.name, doseOf(supplement)].filter(Boolean).join(", ")}
        </span>
      </Link>
      {supplement.taken ? (
        <button
          type="button"
          aria-label={`Pas pris : ${supplement.name}`}
          onClick={() => toggle.mutate({ supplement_id: supplement.id, taken: false })}
          className="flex h-11 w-11 shrink-0 items-center justify-center text-primary-bright active:scale-95"
        >
          <Check aria-hidden className="h-[22px] w-[22px]" strokeWidth={3} />
        </button>
      ) : (
        <RoundButton
          label={`Pris : ${supplement.name}`}
          onClick={() => toggle.mutate({ supplement_id: supplement.id, taken: true })}
        />
      )}
    </div>
  ));
}
