import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { CorpsOverview } from "@/components/corps/CorpsOverview";
import { SanteView } from "@/components/corps/SanteView";
import { CORPS_TAB_KEYS, CORPS_TAB_LABELS, type CorpsTabKey } from "@/lib/fitness/corpsTabs";
import { cn } from "@/lib/utils";
import { CorpsTab } from "@/routes/_authenticated/fitness/CorpsTab";

/**
 * L'écran Corps : une page courte (`CorpsOverview`), et le détail derrière — Objectif | Mesures |
 * Santé, chacun à son adresse (`/corps?onglet=`). Corps reste rangé dans Profil (aucun onglet de plus
 * dans la barre) ; l'onglet Profil reste allumé pendant toute la visite.
 *
 * Basculer d'un détail à l'autre REMPLACE l'entrée d'historique : ce sont des pairs, le retour
 * arrière ramène à la page courte sans rejouer chaque bascule.
 */
export function CorpsScreen({ onglet }: { onglet: CorpsTabKey | undefined }) {
  return (
    <main className="flex flex-1 flex-col px-5 pb-6 pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))]">
      <header className="mb-4 flex items-center gap-1">
        {onglet && (
          <Link
            to="/corps"
            aria-label="Retour à Corps"
            className="-ml-3 flex h-11 w-11 items-center justify-center text-[#c3c3cf]"
          >
            <ArrowLeft aria-hidden className="h-5 w-5" />
          </Link>
        )}
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Corps</h1>
      </header>

      {onglet === undefined ? (
        <CorpsOverview />
      ) : (
        <>
          <nav
            aria-label="Corps"
            className="mb-5 flex gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1"
          >
            {CORPS_TAB_KEYS.map((key) => (
              <Link
                key={key}
                to="/corps"
                search={{ onglet: key }}
                replace
                aria-current={onglet === key ? "page" : undefined}
                className={cn(
                  "flex min-h-[40px] flex-1 items-center justify-center rounded-full text-[13px] font-semibold transition-colors",
                  onglet === key ? "bg-white text-black" : "text-white/60 hover:text-white/85",
                )}
              >
                {CORPS_TAB_LABELS[key]}
              </Link>
            ))}
          </nav>
          {onglet === "mesures" ? <CorpsTab /> : <SanteView part={onglet} />}
        </>
      )}
    </main>
  );
}
