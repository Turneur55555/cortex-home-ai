import type { ComponentType } from "react";
import {
  Apple,
  Barcode,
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
  | "scan"
  | "barcode"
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
        description: "Chercher dans la bibliothèque ou créer un aliment.",
      },
      {
        key: "scan",
        icon: Camera,
        title: "Scanner un repas",
        description: "Reconnaître une assiette en photo.",
      },
      {
        key: "barcode",
        icon: Barcode,
        title: "Scanner un code-barres",
        description: "Ajouter un produit emballé.",
      },
      {
        key: "voice",
        icon: Mic,
        title: "Saisie vocale",
        description: "Décrire un repas à voix haute.",
      },
      {
        key: "import-recipe",
        icon: Link2,
        title: "Importer une recette",
        description: "Coller un lien Instagram, obtenir la fiche.",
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
        title: "Mes recettes",
        description: "Retrouver, modifier et noter tes recettes.",
      },
    ],
  },
  {
    title: "Suivre",
    tools: [
      {
        key: "history",
        icon: Clock,
        title: "Historique",
        description: "Tes journées passées et tes moyennes.",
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
