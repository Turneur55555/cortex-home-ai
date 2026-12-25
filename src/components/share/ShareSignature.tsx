import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * G28 — LE MOT-MARQUE. Mis en capitales par la typographie, pas par la valeur : le texte lu par un
 * lecteur d'écran reste « Cortex » (`lib/brand.ts`).
 */
export function ShareWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-black uppercase tracking-[0.34em]", className)}>{BRAND_NAME}</span>
  );
}

/**
 * G28 — LE PIED DE CARTE SIGNÉ de toute image exportée : le mot-marque, seul. Aucune adresse : la
 * carte est identifiable, elle n'amène personne.
 */
export function ShareSignature() {
  return (
    <p className="mt-6 text-center text-[13px] text-white/45">
      <ShareWordmark />
    </p>
  );
}
