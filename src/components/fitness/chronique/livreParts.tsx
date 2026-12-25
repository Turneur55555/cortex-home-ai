// ============================================================
// LOT C3 — Petits composants UI premium du Livre des Chroniques.
//
// Uniquement de la présentation (verre, glow, shimmer, jauges, rangs).
// Les constantes/projections non-composant vivent dans livreData.ts
// (règle react-refresh). Le rang affiché par RankPill réutilise les
// couleurs officielles du système RPG existant (RANK_TIERS).
// ============================================================

import { motion } from "framer-motion";
import type { RankState } from "@/lib/fitness/exerciseRanks";
import { rankGlowShadow } from "@/components/rpg/rankTheme";
import { gradeName } from "@/lib/fitness/rpg/grade";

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

// ── Jauge de maîtrise fine, remplissage animé ─────────────────────────────────

export function MasteryGauge({
  percent,
  gradient,
  height = "h-1.5",
}: {
  percent: number;
  gradient: string;
  height?: string;
}) {
  return (
    <div className={`w-full overflow-hidden rounded-full bg-white/[0.08] ${height}`}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: gradient }}
        initial={{ width: 0 }}
        whileInView={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
        viewport={{ once: true, margin: "-30px" }}
        transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

// ── Pastille de rang, réutilisant les couleurs officielles du rang ────────────

export function RankPill({ rank }: { rank: RankState }) {
  const c = rank.rank.colors;
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold"
      style={{
        background: c.gradient,
        color: c.text,
        boxShadow: rankGlowShadow(c.glow, 0, 16, -6),
      }}
    >
      {rank.rank.label} — {gradeName(rank.rank.key, rank.levelInRank)}
    </span>
  );
}
