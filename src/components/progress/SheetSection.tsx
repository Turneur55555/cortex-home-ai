import { Flame, Timer } from "lucide-react";
import { PlayerSheet } from "@/components/rpg/playerCard/PlayerSheet";
import { useActivityStreak } from "@/hooks/useActivityStreak";
import { formatDuration } from "@/lib/fitness/progress";

/** La fiche, dépliée depuis Progrès : attributs, courbe, rapport, puis deux compteurs. */
export function SheetSection({ minutes, untimed }: { minutes: number; untimed: number }) {
  const { current: streak } = useActivityStreak();
  return (
    <div className="flex flex-col gap-5">
      <PlayerSheet />
      <dl className="grid grid-cols-2 gap-3">
        <Counter
          icon={<Flame className="h-4 w-4" />}
          label="Série actuelle"
          value={`${streak} j`}
        />
        <Counter
          icon={<Timer className="h-4 w-4" />}
          label="Temps d'entraînement"
          value={formatDuration(minutes)}
          note={
            untimed > 0
              ? `sans ${untimed} séance${untimed > 1 ? "s" : ""} de durée inconnue`
              : undefined
          }
        />
      </dl>
    </div>
  );
}

function Counter({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="rounded-2xl bg-white/[0.03] p-4">
      <dt className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <span className="text-primary-glow">{icon}</span>
        {label}
      </dt>
      <dd className="mt-1.5">
        <span className="block text-[22px] font-extrabold tracking-tight tabular-nums">
          {value}
        </span>
        {note && <span className="mt-0.5 block text-[12px] text-muted-foreground">{note}</span>}
      </dd>
    </div>
  );
}
