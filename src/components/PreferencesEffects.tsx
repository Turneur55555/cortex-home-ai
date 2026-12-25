import { useEffect, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { useUserPreferences } from "@/hooks/useUserPreferences";

/**
 * Applique la préférence « Animations » à toute l'app : framer-motion (`reducedMotion`) et boucles CSS
 * pures, via la classe `.motion-reduce` sur <html>. Les couleurs, elles, sont fixes (`styles.css`).
 */
export function PreferencesEffects({ children }: { children: ReactNode }) {
  const { prefs } = useUserPreferences();

  useEffect(() => {
    document.documentElement.classList.toggle("motion-reduce", !prefs.animations_enabled);
  }, [prefs.animations_enabled]);

  return (
    <MotionConfig reducedMotion={prefs.animations_enabled ? "never" : "always"}>
      {children}
    </MotionConfig>
  );
}
