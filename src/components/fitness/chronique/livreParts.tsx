// ============================================================
// LOT C3 — Petits composants UI premium du Livre des Chroniques.
//
// Uniquement de la présentation (verre, apparitions, jauges).
// ============================================================

import { motion } from "framer-motion";

// ── Titre de section — UNIQUE gabarit pour les 3 modules des Chroniques
//    (Légendes, Forge, Progression) : icône ambrée + titre serif italique +
//    indice optionnel. Toute section d'un module doit passer par ce
//    composant plutôt que recomposer sa propre hiérarchie (règle DA :
//    cohérence visuelle entre modules). ───────────────────────────────────

export function ModuleSectionTitle({
  icon,
  children,
  hint,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="mb-3 px-1">
      <div className="flex items-center gap-2">
        <span className="text-amber-400">{icon}</span>
        <h2 className="font-serif text-[15px] font-semibold italic text-white/90">{children}</h2>
      </div>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

// ── PopIn : apparition pop au scroll + léger hover desktop ────────────────────

export function PopIn({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 10 }}
      whileInView={{ opacity: 1, scale: 1, y: 0 }}
      whileHover={{ scale: 1.02 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ── Jauge fine, remplissage animé : la part d'un groupe face au plus travaillé ──

export function ShareGauge({ percent }: { percent: number }) {
  return (
    <span aria-hidden className="block h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
      <motion.span
        className="block h-full rounded-full bg-gradient-primary"
        initial={{ width: 0 }}
        whileInView={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
        viewport={{ once: true, margin: "-30px" }}
        transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
      />
    </span>
  );
}
