import { ArrowRight } from "lucide-react";

export interface RecordRow {
  key: string;
  name: string;
  weight: number;
  previousWeight: number | null;
}

const kg = (weight: number) => weight.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/** Des records : l'ancienne charge, la nouvelle. Le toucher ouvre la fiche de l'exercice. */
export function RecordRows({
  records,
  onOpen,
}: {
  records: readonly RecordRow[];
  onOpen: (record: RecordRow) => void;
}) {
  return (
    <ul>
      {records.map((record) => (
        <li key={record.key} className="border-t border-white/[0.07]">
          <button
            type="button"
            onClick={() => onOpen(record)}
            className="flex min-h-[46px] w-full items-center gap-3 py-1.5 text-left active:opacity-70"
          >
            <span className="line-clamp-2 min-w-0 flex-1 text-[14.5px] font-semibold leading-[18px] first-letter:uppercase">
              {record.name}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 font-card font-extrabold leading-none">
              {record.previousWeight !== null && (
                <>
                  <span className="text-[21px] text-[#8f8f9e]">{kg(record.previousWeight)}</span>
                  <ArrowRight aria-label="puis" className="h-[15px] w-[15px] text-[#8f8f9e]" />
                </>
              )}
              <span className="text-[27px] text-primary-glow">{kg(record.weight)}</span>
              <span className="-ml-0.5 font-sans text-[12px] font-semibold text-[#a3a3b3]">kg</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
