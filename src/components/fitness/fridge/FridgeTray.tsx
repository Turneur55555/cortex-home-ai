import type { ComponentProps } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MealTray } from "@/components/fitness/meals/MealTray";
import type { FridgeFood } from "@/lib/nutrition/fridge";
import { trayKey } from "./tray";

/** Ce qui est sorti du frigo, prêt à noter. */
export function FridgeTray(props: Omit<ComponentProps<typeof MealTray<FridgeFood>>, "keyOf">) {
  return (
    <AnimatePresence>
      {props.foods.length > 0 && (
        <motion.section
          aria-label="Sorti du frigo"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-x-0 bottom-0 z-20 rounded-t-[30px] border-t border-white/20 bg-[#121118] pt-[13px] shadow-[0_-5px_18px_#000000a6]"
          style={{ paddingBottom: "max(1rem, calc(env(safe-area-inset-bottom) + 0.375rem))" }}
        >
          <MealTray {...props} keyOf={trayKey} />
        </motion.section>
      )}
    </AnimatePresence>
  );
}
