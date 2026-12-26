import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { NutritionTab } from "./fitness/NutritionTab";

export const Route = createFileRoute("/_authenticated/nutrition")({
  head: () => ({
    meta: [
      { title: "Nutrition — ICORTEX" },
      { name: "description", content: "Tes macros, repas et objectifs nutritionnels." },
    ],
  }),
  // Depuis « À noter » : la journée à compléter, et la photo ouverte d'office. Une valeur invalide
  // est ignorée, jamais fatale.
  validateSearch: z.object({
    jour: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .catch(undefined),
    ajout: z.literal("photo").optional().catch(undefined),
  }),
  component: NutritionPage,
});

function NutritionPage() {
  const { jour, ajout } = Route.useSearch();
  return (
    <main
      className="flex flex-1 flex-col px-5 pb-6"
      // La date sert d'en-tête, juste sous l'encoche : les cinq repas tiennent alors sans défiler.
      style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
    >
      <NutritionTab key={jour} initialDate={jour} initialPhoto={ajout === "photo"} />
    </main>
  );
}
