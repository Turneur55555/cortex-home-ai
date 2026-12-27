import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  BookOpen,
  HeartPulse,
  Ruler,
  Settings,
  Shirt,
  Target,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { CapCard } from "@/components/corps/CapCard";
import { GoalConflictCard } from "@/components/corps/GoalConflictCard";
import { MealJournalCard } from "@/components/corps/MealJournalCard";
import { ProfilePhoto } from "@/components/profile/ProfilePhoto";
import { SOFT_BUTTON } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";
import { useAuth } from "@/hooks/use-auth";
import { useGoalCap } from "@/hooks/useGoalCap";
import { useProfile } from "@/hooks/useProfile";
import { useProgressTotals } from "@/hooks/useProgressTotals";
import { useSanteFacts, type SanteFacts } from "@/hooks/useSanteFacts";
import { useSyncAttentionIndicator } from "@/hooks/useSyncAttentionIndicator";
import { formatWeightKg } from "@/lib/fitness/weightLog";
import { describeSyncAttention } from "@/lib/offline/syncQueueSummary";

export const Route = createFileRoute("/_authenticated/profil")({
  head: () => ({
    meta: [
      { title: "Profil — ICORTEX" },
      { name: "description", content: "Ton cap : ce qui était prévu, et ce que dit ta balance." },
    ],
  }),
  component: ProfilPage,
});

/**
 * PROFIL — une seule page pour toi et ton corps (choix de Nathan sur maquette, 27/12/2026). Elle répond
 * à une question : est-ce que ce qui était prévu arrive ? Le reste est à un toucher, et les réglages
 * derrière la roue.
 */
function ProfilPage() {
  const { user } = useAuth();
  const { pseudo } = useProfile(user?.email?.split("@")[0] ?? "Toi");
  const attention = describeSyncAttention(useSyncAttentionIndicator());
  const facts = useSanteFacts();
  const goalCap = useGoalCap(facts);
  const { cap } = goalCap;

  return (
    <main className="flex flex-1 flex-col gap-3.5 px-5 pb-6 pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))]">
      <header className="mb-0.5 flex items-center gap-3">
        <ProfilePhoto size={48} />
        <h1 className="min-w-0 flex-1 truncate text-[28px] font-extrabold leading-tight tracking-tight">
          {pseudo}
        </h1>
        <Link
          to="/reglages"
          aria-label="Réglages"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.09]"
        >
          <Settings aria-hidden className="h-5 w-5" />
          {attention && (
            <span
              aria-hidden
              className="absolute right-2 top-2 h-2 w-2 rounded-full bg-destructive"
            />
          )}
        </Link>
      </header>

      {attention && (
        <Rows>
          <Row icon={AlertTriangle} title={attention} danger link={{ to: "/reglages" }} />
        </Rows>
      )}

      <CapCard {...goalCap} />
      {/* L'objectif décide des cartes qui suivent : tant qu'il se lit, rien ne se pose pour sauter ensuite. */}
      {!facts.loading.goal && (
        <>
          <GoalConflictCard goal={facts.physicalGoal} />
          <MealJournalCard
            since={cap?.startDate ?? null}
            explainsGap={cap?.status === "ready" && !cap.onTrack}
          />

          <Rows>
            <Row
              icon={Target}
              title="Mon objectif"
              detail={describeGoal(facts.physicalGoal)}
              link={{ to: "/corps", search: { onglet: "objectif" } }}
            />
            <Row
              icon={Ruler}
              title="Mes mesures"
              detail="Mensurations, masse grasse, analyses"
              link={{ to: "/corps", search: { onglet: "mesures" } }}
            />
            <Row
              icon={HeartPulse}
              title="Santé en détail"
              detail="Calories, macros, activité"
              link={{ to: "/corps", search: { onglet: "sante" } }}
            />
            <ProgressRow />
          </Rows>
          <div className="grid grid-cols-2 gap-3.5">
            <SmallLink to="/dressing" icon={Shirt} label="Dressing" />
            <SmallLink to="/livres" icon={BookOpen} label="Bibliothèque" />
          </div>
        </>
      )}
    </main>
  );
}

function describeGoal(goal: SanteFacts["physicalGoal"]): string {
  if (!goal) return "Choisis un poids à viser";
  const targets = [
    goal.targetWeightKg != null && `${formatWeightKg(goal.targetWeightKg)} kg`,
    goal.targetBodyFatPercent != null &&
      `${formatWeightKg(goal.targetBodyFatPercent)} % de masse grasse`,
  ].filter(Boolean);
  return targets.join(" et ") || "Rythme, trajectoire, modifier";
}

function ProgressRow() {
  const totals = useProgressTotals();
  const plural = (count: number, word: string) =>
    `${count.toLocaleString("fr-FR")} ${word}${count > 1 ? "s" : ""}`;
  return (
    <Row
      icon={TrendingUp}
      title="Progrès"
      detail={
        totals
          ? `${plural(totals.sessions, "séance")}, ${plural(totals.records, "record")}`
          : "Séances, records, muscles"
      }
      link={{ to: "/progression" }}
    />
  );
}

function SmallLink({
  to,
  icon: Icon,
  label,
}: {
  to: "/dressing" | "/livres";
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Link to={to} className={`${SOFT_BUTTON} gap-2 text-[#c3c3cf]`}>
      <Icon aria-hidden className="h-4 w-4" />
      {label}
    </Link>
  );
}
