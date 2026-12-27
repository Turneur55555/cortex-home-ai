import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { SanteView } from "@/components/corps/SanteView";
import { CORPS_TAB_KEYS, CORPS_TAB_LABELS, type CorpsTabKey } from "@/lib/fitness/corpsTabs";
import { cn } from "@/lib/utils";
import { CorpsTab } from "@/routes/_authenticated/fitness/CorpsTab";

/**
 * Le détail du corps, derrière Profil : Objectif | Mesures | Santé, chacun à son adresse
 * (`/corps?onglet=`). La page courte est Profil elle-même depuis le 27/12/2026.
 *
 * Basculer d'un détail à l'autre REMPLACE l'entrée d'historique : ce sont des pairs, le retour
 * arrière ramène à Profil sans rejouer chaque bascule.
 */
export function CorpsScreen({ onglet }: { onglet: CorpsTabKey }) {
  return (
    <main className="flex flex-1 flex-col px-5 pb-6 pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))]">
      <header className="mb-4 flex items-center gap-1">
        <Link
          to="/profil"
          aria-label="Retour à Profil"
          className="-ml-3 flex h-11 w-11 items-center justify-center text-[#c3c3cf]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Corps</h1>
      </header>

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
    </main>
  );
}
