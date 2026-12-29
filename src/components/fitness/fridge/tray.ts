import { useState } from "react";
import type { FridgeBox, FridgeFood } from "@/lib/nutrition/fridge";
import { foodKey } from "@/lib/nutrition/habits";

/** Un favori est une portion à part : il ne se confond pas avec le même aliment pesé. */
export const trayKey = (food: Pick<FridgeFood, "name" | "source">) =>
  food.source === "favorite" ? `favori:${foodKey(food.name)}` : foodKey(food.name);

const without = (foods: readonly FridgeFood[], removed: readonly FridgeFood[]) => {
  const keys = new Set(removed.map(trayKey));
  return foods.filter((food) => !keys.has(trayKey(food)));
};

/** Ce qui est sorti du frigo, pas encore noté. */
export function useTray() {
  const [foods, setFoods] = useState<FridgeFood[]>([]);
  const [openBox, setOpenBox] = useState<FridgeBox | null>(null);

  const has = (food: FridgeFood) => foods.some((f) => trayKey(f) === trayKey(food));
  // Celle qu'on a sortie, et elle seule : « Edamame » tient tout entière dans « Edamame, œufs ».
  const holds = (box: FridgeBox) => openBox?.id === box.id && box.foods.every(has);
  const add = (food: FridgeFood) =>
    setFoods((all) =>
      all.some((f) => trayKey(f) === trayKey(food))
        ? all.map((f) => (trayKey(f) === trayKey(food) ? food : f))
        : [...all, food],
    );
  const remove = (...removed: FridgeFood[]) => setFoods((all) => without(all, removed));

  return {
    foods,
    has,
    holds,
    add,
    remove,
    /** Un aliment de l'étagère s'allume dès que ce même aliment est sorti, quel que soit son libellé. */
    matching: (food: FridgeFood) =>
      foods.filter((f) =>
        food.source === "favorite" || f.source === "favorite"
          ? trayKey(f) === trayKey(food)
          : f.label === food.label,
      ),
    /** Vide le plateau, ou le remplace d'un coup (un repas qu'on modifie). */
    swap: (next: readonly FridgeFood[]) => {
      setFoods([...next]);
      setOpenBox(null);
    },
    replace: (before: FridgeFood, after: FridgeFood) =>
      setFoods((all) => all.map((f) => (trayKey(f) === trayKey(before) ? after : f))),
    /** On ne mange qu'un plat : une autre boîte remplace la première, pas ce qu'on a ajouté autour. */
    toggleBox: (box: FridgeBox) => {
      if (holds(box)) {
        remove(...box.foods);
        setOpenBox(null);
        return;
      }
      setFoods((all) => [
        ...without(openBox ? without(all, openBox.foods) : all, box.foods),
        ...box.foods,
      ]);
      setOpenBox(box);
    },
  };
}
