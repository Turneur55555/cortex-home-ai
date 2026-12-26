import { motion } from "framer-motion";
import type { FoodFamily } from "@/lib/nutrition/foodFamilies";
import { cn } from "@/lib/utils";

/** Un fichier par famille d'aliments, plus celui des compléments. */
type Drawing = FoodFamily | "complement";

// Moins de 2 Ko chacun : Vite les inclut dans le paquet, rien ne manque hors connexion.
const FILES = import.meta.glob<string>("../../../assets/aliments/*.svg", {
  eager: true,
  import: "default",
});

/**
 * L'aliment, dessiné. À moitié éteint tant que rien n'est noté, il reprend ses couleurs d'un petit
 * rebond. Purement décoratif : le nom de l'aliment est toujours écrit à côté.
 */
export function FoodItem({
  drawing,
  size,
  faded = false,
}: {
  drawing: Drawing;
  size: number;
  faded?: boolean;
}) {
  return (
    <motion.img
      src={FILES[`../../../assets/aliments/${drawing}.svg`]}
      alt=""
      width={size}
      height={size}
      draggable={false}
      initial={false}
      animate={{ opacity: faded ? 0.5 : 1, scale: faded ? 0.9 : 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 16 }}
      className="pointer-events-none shrink-0 select-none"
    />
  );
}

/** La case d'un aliment, dans un repas ouvert. Contour doré : il apporte au moins 10 g de protéines. */
export function FoodSlot({
  drawing,
  rich,
  faded = false,
}: {
  drawing: Drawing;
  rich: boolean;
  faded?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[13px] border-[1.5px]",
        rich
          ? "border-primary-bright bg-primary-bright/[0.13]"
          : "border-white/[0.13] bg-white/[0.05]",
      )}
    >
      <FoodItem drawing={drawing} size={30} faded={faded} />
    </span>
  );
}
