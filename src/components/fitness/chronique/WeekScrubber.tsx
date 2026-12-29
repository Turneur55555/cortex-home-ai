import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { isoWeekNumber, weekRangeLabel } from "@/lib/fitness/weeklyReport";
import { shortTonnage } from "@/lib/fitness/strength";
import { monthTicks, visibleBars, type WeekBar } from "@/lib/fitness/weekBoard";
import { cn } from "@/lib/utils";

const BAR_AREA_PX = 74;
const MIN_BAR_PX = 5;

/** « Semaine 51, 14 au 20 décembre, 22 t » : ce qu'annonce un lecteur d'écran. */
function describeBar({ weekStart, tonnageKg, records }: WeekBar): string {
  const parts = [
    `Semaine ${isoWeekNumber(weekStart)}`,
    weekRangeLabel(weekStart),
    tonnageKg > 0 ? shortTonnage(tonnageKg) : "pas de charge",
  ];
  if (records > 0) parts.push(`${records} record${records > 1 ? "s" : ""}`);
  return parts.join(", ");
}

/**
 * Une barre par semaine. On en touche une, ou on glisse le doigt : la semaine suit. Un geste vertical
 * fait défiler la page comme partout (`touch-pan-y`).
 */
export function WeekScrubber({
  bars,
  selected,
  currentWeek,
  maxWeekKg,
  onSelect,
}: {
  bars: readonly WeekBar[];
  /** `null` : aucune semaine choisie, on regarde tout depuis le départ. */
  selected: string | null;
  currentWeek: string;
  maxWeekKg: number;
  onSelect: (weekStart: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const shown = visibleBars(bars, selected ?? currentWeek);
  const position = bars.findIndex((bar) => bar.weekStart === (selected ?? currentWeek));

  const selectAt = (clientX: number) => {
    const rect = track.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const index = Math.floor(((clientX - rect.left) / rect.width) * shown.length);
    const bar = shown[Math.max(0, Math.min(shown.length - 1, index))];
    if (bar && bar.weekStart !== selected) onSelect(bar.weekStart);
  };

  const start = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    selectAt(event.clientX);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) selectAt(event.clientX);
  };
  const stop = () => {
    dragging.current = false;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    const target =
      event.key === "Home"
        ? bars[0]
        : event.key === "End"
          ? bars.at(-1)
          : bars[position + (step ?? 0)];
    if ((step === undefined && event.key !== "Home" && event.key !== "End") || !target) return;
    event.preventDefault();
    onSelect(target.weekStart);
  };

  return (
    <div className="mt-3">
      <p className="flex items-center justify-end gap-1.5 text-[11px] font-medium text-[#8f8f9e]">
        <span aria-hidden className="h-[5px] w-[5px] rounded-full bg-white" />
        record
      </p>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Semaine"
        aria-valuemin={1}
        aria-valuemax={bars.length}
        aria-valuenow={position + 1}
        aria-valuetext={selected ? describeBar(bars[position]) : "Tout depuis le départ"}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        onKeyDown={onKeyDown}
        className="flex cursor-pointer touch-pan-y select-none items-end rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-glow/60"
      >
        {shown.map((bar) => (
          <Bar
            key={bar.weekStart}
            bar={bar}
            heightPx={
              bar.tonnageKg > 0 && maxWeekKg > 0
                ? Math.max(MIN_BAR_PX, (bar.tonnageKg / maxWeekKg) * BAR_AREA_PX)
                : 0
            }
            isSelected={bar.weekStart === selected}
            isCurrent={bar.weekStart === currentWeek}
          />
        ))}
      </div>
      <div aria-hidden className="relative mt-1 h-4">
        {monthTicks(shown).map(({ index, label }) => (
          <span
            key={index}
            className="absolute whitespace-nowrap text-[11px] font-medium text-[#8f8f9e]"
            style={{ left: `${(index / shown.length) * 100}%` }}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Bar({
  bar,
  heightPx,
  isSelected,
  isCurrent,
}: {
  bar: WeekBar;
  heightPx: number;
  isSelected: boolean;
  isCurrent: boolean;
}) {
  return (
    <span
      data-week={bar.weekStart}
      className="flex min-w-0 flex-1 flex-col items-center px-[1.5px]"
      // Toute la hauteur se touche, même sous une petite barre.
      style={{ height: BAR_AREA_PX + 26 }}
    >
      <span className="flex w-full max-w-[14px] flex-1 flex-col items-center justify-end">
        {bar.records > 0 && (
          <span className="mb-[5px] h-[5px] w-[5px] shrink-0 rounded-full bg-white" />
        )}
        <span
          className={cn(
            "w-full shrink-0 rounded-[3px]",
            heightPx === 0
              ? "h-[3px] bg-[#33323d]"
              : isSelected
                ? "bg-[linear-gradient(180deg,var(--primary-glow),var(--primary))]"
                : isCurrent
                  ? "border border-dashed border-[#a3a3b3] bg-heat-1/60"
                  : "bg-[#6d5720]",
          )}
          style={heightPx > 0 ? { height: heightPx } : undefined}
        />
      </span>
      <span
        className={cn(
          "mt-[3px] h-0 w-0 border-x-[6px] border-b-[6px] border-x-transparent",
          isSelected ? "border-b-primary-glow" : "border-b-transparent",
        )}
      />
    </span>
  );
}
