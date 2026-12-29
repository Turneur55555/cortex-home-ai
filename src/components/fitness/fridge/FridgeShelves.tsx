import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import type { FoodFamily } from "@/lib/nutrition/foodFamilies";
import { shelfOf, type FridgeBox, type FridgeFood } from "@/lib/nutrition/fridge";
import { byProteins } from "@/lib/nutrition/mealFoods";
import { capitalizeFood } from "@/lib/nutrition/foodFamilies";
import { cn } from "@/lib/utils";
import { useHold } from "./useHold";

export const kcal = (value: number | null) =>
  `${Math.round(value ?? 0).toLocaleString("fr-FR")} kcal`;
export const weight = (grams: number) =>
  `${grams.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} g`;

const NO_CALLOUT = "select-none [-webkit-touch-callout:none]";

/** Une étagère : elle se glisse sur le côté quand elle déborde. */
export function ShelfRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="fridge-shelf relative h-[109px]">
      <h2 className="pointer-events-none absolute left-[17px] top-[2px] z-[3] text-[12px] font-semibold leading-[15px] text-[#e9e6dd] [text-shadow:0_1px_3px_#000000a6]">
        {title}
      </h2>
      <div aria-hidden className="fridge-edge absolute inset-x-0 top-[74px] h-[35px]" />
      <ul className="absolute inset-0 z-[2] flex overflow-x-auto overscroll-x-contain px-[9px] pt-[11px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </ul>
    </section>
  );
}

function Cell({
  label,
  name,
  detail,
  on,
  lit = false,
  onTap,
  onHold,
  children,
}: {
  label: string;
  name: string;
  detail: string;
  on: boolean;
  /** Conseillée ce soir : allumée avant qu'on y touche. */
  lit?: boolean;
  onTap: () => void;
  onHold: () => void;
  children: ReactNode;
}) {
  const hold = useHold(onHold);
  return (
    <li className="shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-pressed={on}
        onClick={onTap}
        {...hold}
        className={cn("block min-w-[62px] px-[5px] active:opacity-80", NO_CALLOUT)}
      >
        <span
          className={cn(
            "relative flex h-[63px] items-end justify-center",
            (on || lit) && "fridge-lit",
          )}
        >
          <span
            className={cn(
              "relative origin-bottom drop-shadow-[0_5px_3px_#00000099] transition-transform",
              on && "-translate-y-0.5 scale-[1.06]",
            )}
          >
            {children}
          </span>
          {on && (
            <span className="absolute bottom-0.5 right-0 flex h-[21px] w-[21px] items-center justify-center rounded-full bg-primary-glow text-[#191204] ring-[2.5px] ring-[#1c1a1f]">
              <Check aria-hidden className="h-3 w-3" strokeWidth={4} />
            </span>
          )}
        </span>
        <span
          className={cn(
            "block max-w-[104px] truncate pt-[5px] text-center text-[12px] font-semibold leading-[14px] tracking-[-0.02em]",
            (on || lit) && "text-primary-glow",
          )}
        >
          {name}
        </span>
        <span
          className={cn(
            "block text-center text-[11.5px] leading-[13px] text-[#b9b8c5]",
            (on || lit) && "text-primary-glow",
          )}
        >
          {detail}
        </span>
      </button>
    </li>
  );
}

export function FoodCell({
  food,
  on,
  onTap,
  onHold,
}: {
  food: FridgeFood;
  on: boolean;
  onTap: () => void;
  onHold: () => void;
}) {
  const name = capitalizeFood(food.label);
  const detail = food.grams != null ? weight(food.grams) : kcal(food.base.calories);
  return (
    <Cell
      label={`${name}, ${detail}`}
      name={name}
      detail={detail}
      on={on}
      onTap={onTap}
      onHold={onHold}
    >
      <FoodItem drawing={food.family} size={56} />
    </Cell>
  );
}

/** Le couvercle a la couleur de ce qui change d'une boîte à l'autre. */
const LIDS: Partial<Record<FoodFamily, string>> = {
  "patate-douce": "#b5623c",
  carotte: "#f28a24",
  edamame: "#6fb63a",
  brocoli: "#4f9a3a",
  salade: "#6fb63a",
  courgette: "#5b9a3c",
  tomate: "#e2432f",
  "chou-rouge": "#8a3f97",
  saumon: "#f0825f",
  poisson: "#7ba6cf",
  lait: "#6d9fe6",
  proteine: "#d9a92b",
  cereales: "#dba24a",
  "beurre-cacahuete": "#b5762f",
};
const PLAIN_LID = "#d8d2c3";

function lidOf(box: FridgeBox, base: readonly string[]): string {
  const own = box.foods.filter((food) => !base.includes(food.label));
  // Un œuf en plus : couvercle jaune, pour ne pas confondre avec la même boîte sans œuf.
  if (base.length > 0 && own.length > 1 && own.some((food) => food.family === "oeuf"))
    return "#f4c430";
  return own.map((food) => LIDS[food.family]).find(Boolean) ?? PLAIN_LID;
}

/** Quatre aliments au plus dans la boîte : la base derrière, ce qui la distingue devant. */
function boxFoods(box: FridgeBox, base: readonly string[]): FoodFamily[] {
  const weighed = [...box.foods].sort((a, b) => byProteins(a.base, b.base));
  const isOwn = (food: FridgeFood) => base.length > 0 && !base.includes(food.label);
  const own = weighed.filter(isOwn).sort((a, b) => {
    const rank = (food: FridgeFood) => (shelfOf(food.family) === "legumes" ? 0 : 1);
    return rank(a) - rank(b);
  });
  const common = weighed.filter((food) => !isOwn(food));
  const families = [...common.slice(0, base.length > 0 ? 2 : 3), ...own.slice(0, 2)];
  return [...new Set(families.map((food) => food.family))];
}

const PLACES = [
  { size: 39, className: "left-4 bottom-0.5" },
  { size: 32, className: "left-0 bottom-0" },
  { size: 38, className: "-right-px bottom-0" },
  { size: 29, className: "right-[21px] -bottom-0.5" },
];

export function BoxCell({
  box,
  base,
  on,
  lit,
  onTap,
  onHold,
}: {
  box: FridgeBox;
  base: readonly string[];
  on: boolean;
  lit: boolean;
  onTap: () => void;
  onHold: () => void;
}) {
  return (
    <Cell
      label={`${[...base, box.name].join(", ")} : ${box.calories} kcal, ${box.proteins} g de protéines${lit ? ", conseillée" : ""}`}
      name={box.name}
      detail={kcal(box.calories)}
      on={on}
      lit={lit}
      onTap={onTap}
      onHold={onHold}
    >
      <span className="fridge-box block" style={{ "--lid": lidOf(box, base) } as CSSProperties}>
        <span className="fridge-lid" />
        <span className="fridge-inside">
          {boxFoods(box, base).map((family, i) => (
            <span key={family} className={cn("absolute", PLACES[i].className)}>
              <FoodItem drawing={family} size={PLACES[i].size} />
            </span>
          ))}
        </span>
        <span className="fridge-glass" />
      </span>
    </Cell>
  );
}
