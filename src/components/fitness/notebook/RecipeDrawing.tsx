import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { drawnFoods, type NotebookIngredient } from "@/lib/nutrition/notebook";

/** Le plus lourd au milieu, les autres autour : place et taille en pixels, pour une page de 294. */
const SPOTS = [
  { size: 134, left: 80, top: 8, turn: 0 },
  { size: 78, left: 22, top: 62, turn: -10 },
  { size: 66, left: 208, top: 10, turn: 14 },
  { size: 52, left: 40, top: 4, turn: -6 },
  { size: 54, left: 212, top: 86, turn: 8 },
] as const;
const WIDTH = 294;

/** Le plat, dessiné avec ce qu'on met dedans : les photos d'Instagram meurent en quelques jours. */
export function RecipeDrawing({ ingredients }: { ingredients: readonly NotebookIngredient[] }) {
  return (
    <div aria-hidden className="relative mx-auto h-[150px] shrink-0" style={{ width: WIDTH }}>
      <div className="absolute inset-x-4 inset-y-1 bg-[radial-gradient(closest-side,#f0c86a,#f7eed900)] opacity-70" />
      {drawnFoods(ingredients).map((family, i) => {
        const { size, left, top, turn } = SPOTS[i];
        return (
          <span
            key={family}
            className="absolute drop-shadow-[0_8px_7px_#5b431433]"
            style={{ left, top, rotate: `${turn}deg`, zIndex: i === 0 ? 0 : 1 }}
          >
            <FoodItem drawing={family} size={size} />
          </span>
        );
      })}
    </div>
  );
}
