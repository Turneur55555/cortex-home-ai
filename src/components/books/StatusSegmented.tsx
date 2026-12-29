import { motion } from "framer-motion";
import { KIND_WORDS } from "@/lib/books/kinds";
import { BOOK_STATUS_EDIT_ORDER, type BookStatus, type SagaKind } from "@/lib/books/types";

/** Sélecteur de statut façon iOS : une pastille qui glisse sous l'option choisie. */
export function StatusSegmented({
  kind,
  value,
  onChange,
}: {
  kind: SagaKind;
  /** `null` : pas encore dans la liste. */
  value: BookStatus | null;
  onChange: (s: BookStatus) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Statut"
      className="grid grid-cols-3 gap-1 rounded-2xl bg-white/[0.07] p-1"
    >
      {BOOK_STATUS_EDIT_ORDER.map((s) => {
        const active = s === value;
        return (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(s)}
            className={`relative h-11 rounded-xl text-[14px] font-semibold transition-colors ${
              active ? "text-[#191204]" : "text-[#c3c3cf]"
            }`}
          >
            {active && (
              <motion.span
                layoutId="book-status-pill"
                className="absolute inset-0 rounded-xl bg-primary-glow"
                transition={{ type: "spring", damping: 30, stiffness: 380 }}
              />
            )}
            <span className="relative">{KIND_WORDS[kind].status[s]}</span>
          </button>
        );
      })}
    </div>
  );
}
