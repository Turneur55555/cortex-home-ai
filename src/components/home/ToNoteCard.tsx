import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { WeighInEntry } from "@/components/corps/WeighInEntry";
import {
  KICKER,
  MAIN_BUTTON,
  NOTE_CARD,
  SOFT_BUTTON,
  SOFT_TEXT,
} from "@/components/shared/noteStyles";
import { useAddMealEntries } from "@/hooks/useAddMealEntries";
import { useToNote } from "@/hooks/useToNote";
import { foodList, mealFoods } from "@/lib/nutrition/mealFoods";

const DISMISSED_KEY = "cortex.toNote.dismissedOn";

function dismissedOn(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

/** « jeudi 24 » */
const dayLabel = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" });

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase("fr-FR") + text.slice(1);

/**
 * « À noter » — en tête de l'Accueil : le dîner d'hier et la pesée, réglés sans
 * quitter l'écran. Invisible quand rien ne manque ; la croix la range jusqu'à demain.
 */
export function ToNoteCard() {
  const { today, yesterday, dinner, usualDinner, weighIn } = useToNote();
  const { addMeal, isPending } = useAddMealEntries();
  const [dismissed, setDismissed] = useState(dismissedOn);

  if ((!dinner && !weighIn) || dismissed === today) return null;
  const usualFoods = usualDinner?.items.map((item) => item.entry) ?? null;

  const dismiss = () => {
    setDismissed(today);
    try {
      localStorage.setItem(DISMISSED_KEY, today);
    } catch {
      // Stockage indisponible : la carte reviendra à la prochaine ouverture.
    }
  };

  return (
    <section aria-label="À noter" className={`relative mb-4 ${NOTE_CARD}`}>
      <p className={KICKER}>À noter · 1 minute</p>
      <button
        type="button"
        aria-label="Plus tard"
        onClick={dismiss}
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center text-[#a9a9b8] active:scale-95"
      >
        <X aria-hidden className="h-4 w-4" />
      </button>

      {dinner && (
        <div className="mt-3">
          <h2 className="text-base font-bold leading-tight">Dîner d'hier</h2>
          <p className={SOFT_TEXT}>{capitalize(dayLabel(yesterday))} : rien de noté</p>
          {/* Un toucher l'écrit : on voit d'abord ce qui sera noté. */}
          {usualFoods && (
            <p className="mt-2 text-[14px] font-semibold leading-snug">
              {foodList(mealFoods(usualFoods))}
            </p>
          )}
          <div className="mt-2.5 flex gap-2">
            {usualDinner && usualFoods ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => addMeal(yesterday, "diner", usualFoods)}
                className={`${MAIN_BUTTON} flex-1`}
              >
                Comme d'habitude · {usualDinner.totals.calories.toLocaleString("fr-FR")} kcal
              </button>
            ) : (
              <Link
                to="/nutrition"
                search={{ jour: yesterday }}
                className={`${MAIN_BUTTON} flex-1`}
              >
                Choisir un dîner
              </Link>
            )}
            <Link
              to="/nutrition"
              search={{ jour: yesterday, ajout: "photo" }}
              className={SOFT_BUTTON}
            >
              Photo
            </Link>
          </div>
        </div>
      )}

      {dinner && weighIn && <hr className="my-3.5 border-white/[0.09]" />}

      {weighIn && (
        <div className={`flex items-center justify-between gap-2 ${dinner ? "" : "mt-3"}`}>
          <div className="min-w-0">
            <h2 className="text-base font-bold leading-tight">Ta pesée</h2>
            <p className={SOFT_TEXT}>Il y a {weighIn.daysSince} jours</p>
          </div>
          <WeighInEntry lastWeightKg={weighIn.lastWeightKg} today={today} />
        </div>
      )}
    </section>
  );
}
