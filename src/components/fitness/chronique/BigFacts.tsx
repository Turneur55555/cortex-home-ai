import { cn } from "@/lib/utils";

export interface BigFact {
  value: string;
  label: string;
  tone?: "good";
}

/** Une rangée de grands chiffres, entre deux filets. */
export function BigFacts({ facts }: { facts: readonly BigFact[] }) {
  return (
    <dl className="mt-4 flex border-y border-white/[0.08] py-3.5">
      {facts.map(({ value, label, tone }, index) => (
        <div
          key={label}
          className={cn(
            "flex min-w-0 flex-1 flex-col-reverse text-center",
            index > 0 && "border-l border-white/[0.07]",
          )}
        >
          <dt className="mt-[3px] whitespace-nowrap text-[12px] leading-4 text-[#a3a3b3]">
            {label}
          </dt>
          <dd
            className={cn(
              "whitespace-nowrap font-card text-[30px] font-extrabold leading-[0.95]",
              tone === "good" && "text-emerald-400",
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
