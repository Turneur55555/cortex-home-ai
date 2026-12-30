import { motion } from "framer-motion";
import { FoodItem } from "@/components/fitness/meals/FoodItem";
import { plateAmount, type Plate, type PlateFood } from "@/lib/nutrition/plate";

/** Le panier se compose sur 402 points de large, puis suit la largeur de l'écran. */
const WIDTH = 402;
const HEIGHT = 330;
const scaled = (points: number) => `${(points / WIDTH) * 100}cqw`;

interface Slot {
  size: number;
  left: number;
  top: number;
  turn: number;
}
/** Du plus lourd au plus léger ; la boisson a sa place, en haut au milieu. */
const SOLIDS: readonly Slot[] = [
  { size: 146, left: 34, top: 14, turn: -8 },
  { size: 112, left: 262, top: 72, turn: 0 },
  { size: 100, left: 190, top: 194, turn: 0 },
  { size: 86, left: 10, top: 212, turn: -6 },
  { size: 76, left: 300, top: 214, turn: 0 },
  { size: 72, left: 112, top: 214, turn: 6 },
];
const DRINK: Slot = { size: 104, left: 178, top: 6, turn: 8 };

/** Ce que tu manges le plus, posé devant toi, chacun avec sa quantité. */
export function Basket({ plate }: { plate: Plate }) {
  const placed: Array<[PlateFood, Slot]> = plate.solids.map((food, i) => [food, SOLIDS[i]]);
  if (plate.drink) placed.push([plate.drink, DRINK]);
  return (
    <div className="-mx-4 [container-type:inline-size]">
      <ul
        aria-label="Ce que tu manges le plus"
        className="relative"
        style={{ height: scaled(HEIGHT) }}
      >
        {placed.map(([food, { size, left, top, turn }], i) => {
          const { amount, name } = plateAmount(food);
          return (
            <motion.li
              key={food.label}
              initial={{ opacity: 0, y: -22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 18, delay: i * 0.045 }}
              className="absolute text-center"
              style={{ left: scaled(left), top: scaled(top), width: scaled(size) }}
            >
              <span
                className="block drop-shadow-[0_12px_10px_#000b] [&>img]:h-auto [&>img]:w-full"
                style={{ transform: `rotate(${turn}deg)` }}
              >
                <FoodItem drawing={food.family} size={size} />
              </span>
              <span className="relative -mt-2 flex flex-col items-center whitespace-nowrap">
                <span className="font-card text-[22px] font-extrabold leading-[20px]">
                  {amount}{" "}
                </span>
                <span className="mt-0.5 text-[12px] font-semibold leading-[15px] text-[#d6d2c6]">
                  {name}
                </span>
              </span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}
