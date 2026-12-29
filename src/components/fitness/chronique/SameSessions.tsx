import { shortTonnage } from "@/lib/fitness/strength";
import type { SameSession } from "@/lib/fitness/progress";
import { cn } from "@/lib/utils";

const BAR_AREA_PX = 64;

const dayMonth = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" });

/** « 8 % de plus que la fois d'avant » : la comparaison en toutes lettres, sans jugement. */
function compare(sessions: readonly SameSession[], currentId: string): string | null {
  const index = sessions.findIndex((session) => session.id === currentId);
  const [before, now] = [sessions[index - 1], sessions[index]];
  if (!before || !now) return null;
  const delta = Math.round(((now.tonnageKg - before.tonnageKg) / before.tonnageKg) * 100);
  if (delta === 0) return "Autant que la fois d'avant";
  return `${Math.abs(delta)} % de ${delta > 0 ? "plus" : "moins"} que la fois d'avant`;
}

/** La charge de chaque séance du même nom ; on touche une barre pour aller la lire. */
export function SameSessions({
  name,
  sessions,
  currentId,
  onOpen,
}: {
  name: string;
  sessions: readonly SameSession[];
  currentId: string;
  onOpen: (id: string) => void;
}) {
  if (sessions.length === 0) return null;
  const heaviest = Math.max(...sessions.map((session) => session.tonnageKg));
  const comparison = compare(sessions, currentId);
  return (
    <section aria-label={`Tes séances ${name}`} className="mt-7">
      <h2 className="text-[19px] font-extrabold tracking-tight">Tes séances « {name} »</h2>
      {comparison && <p className="mt-0.5 text-[13.5px] text-[#c3c3cf]">{comparison}</p>}
      <ul className="mt-4 flex items-end gap-1.5">
        {sessions.map((session) => {
          const isCurrent = session.id === currentId;
          return (
            <li key={session.id} className="min-w-0 max-w-[52px] flex-1">
              <button
                type="button"
                aria-current={isCurrent ? "true" : undefined}
                aria-label={`${dayMonth(session.date)} : ${shortTonnage(session.tonnageKg)}`}
                disabled={isCurrent}
                onClick={() => onOpen(session.id)}
                className="flex w-full flex-col items-center active:opacity-70"
              >
                <span
                  className={cn(
                    "mb-1 whitespace-nowrap font-card text-[14px] font-bold leading-4",
                    isCurrent ? "text-foreground" : "text-[#a3a3b3]",
                  )}
                >
                  {shortTonnage(session.tonnageKg)}
                </span>
                <span
                  className={cn(
                    "w-full max-w-6 rounded-t-[5px]",
                    isCurrent
                      ? "bg-[linear-gradient(180deg,var(--primary-glow),var(--primary))]"
                      : "bg-[#6d5720]",
                  )}
                  style={{ height: Math.max(4, (session.tonnageKg / heaviest) * BAR_AREA_PX) }}
                />
                <span
                  className={cn(
                    "mt-1.5 text-[11px] leading-4",
                    isCurrent ? "font-bold text-foreground" : "text-[#8f8f9e]",
                  )}
                >
                  {dayMonth(session.date)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
