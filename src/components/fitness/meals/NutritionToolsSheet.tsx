import type { ComponentType } from "react";
import {
  Apple,
  Calendar,
  Camera,
  ChevronRight,
  Clock,
  Copy,
  Link2,
  Mic,
  Pill,
  Sparkles,
  Target,
  Utensils,
} from "lucide-react";
import { DragSheet } from "@/components/shared/DragSheet";

export type NutritionTool =
  | "manual"
  | "camera"
  | "voice"
  | "import-recipe"
  | "recipes"
  | "analysis"
  | "history"
  | "copy-yesterday"
  | "copy-day"
  | "goals"
  | "supplements";

interface Tool {
  key: NutritionTool;
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
}

const SECTIONS: ReadonlyArray<{ title: string; tools: readonly Tool[] }> = [
  {
    title: "Ajouter",
    tools: [
      {
        key: "manual",
        icon: Apple,
        title: "Ajouter un aliment",
        description: "Ouvrir le frigo, chercher ou créer un aliment.",
      },
      {
        key: "camera",
        icon: Camera,
        title: "Ouvrir le viseur",
        description: "Un plat, un code-barres ou une étiquette.",
      },
      {
        key: "voice",
        icon: Mic,
        title: "Dicter un repas",
        description: "Le décrire à voix haute, ou l'écrire.",
      },
      {
        key: "import-recipe",
        icon: Link2,
        title: "Importer une recette",
        description: "Coller un lien Instagram, elle prend sa page.",
      },
    ],
  },
  {
    title: "Reprendre",
    tools: [
      {
        key: "copy-yesterday",
        icon: Copy,
        title: "Copier hier",
        description: "Reproduire les repas de la veille sur ce jour.",
      },
      {
        key: "copy-day",
        icon: Calendar,
        title: "Copier une journée",
        description: "Reprendre les repas d'une journée choisie.",
      },
      {
        key: "recipes",
        icon: Utensils,
        title: "Ton carnet",
        description: "Tes recettes, page par page, à noter quand tu les fais.",
      },
    ],
  },
  {
    title: "Suivre",
    tools: [
      {
        key: "history",
        icon: Clock,
        title: "Dans ton assiette",
        description: "Ce que tu manges, tes moyennes, tes journées à finir.",
      },
      {
        key: "analysis",
        icon: Sparkles,
        title: "Analyse IA",
        description: "Une analyse détaillée de ton alimentation.",
      },
      {
        key: "goals",
        icon: Target,
        title: "Objectifs",
        description: "Tes calories, protéines, glucides et lipides.",
      },
      {
        key: "supplements",
        icon: Pill,
        title: "Compléments",
        description: "Ajouter, modifier ou mettre en pause.",
      },
    ],
  },
];

/** Toutes les actions du module Nutrition, au même endroit. */
export function NutritionToolsSheet({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (tool: NutritionTool) => void;
}) {
  return (
    <DragSheet open={open} title="Outils" onClose={onClose}>
      {SECTIONS.map(({ title, tools }) => (
        <section key={title} aria-label={title} className="mb-5">
          <h3 className="mb-1.5 text-sm font-semibold text-[#a9a9b8]">{title}</h3>
          <ul className="rounded-3xl bg-white/[0.04] px-3.5">
            {tools.map(({ key, icon: Icon, title: name, description }) => (
              <li key={key} className="border-t border-white/[0.07] first:border-t-0">
                <button
                  type="button"
                  onClick={() => onSelect(key)}
                  className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left active:opacity-70"
                >
                  <Icon aria-hidden className="mx-1 h-5 w-5 shrink-0 text-primary-bright" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold leading-5">{name}</span>
                    <span className="block text-[13px] leading-[17px] text-[#a9a9b8]">
                      {description}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#a9a9b8]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </DragSheet>
  );
}
