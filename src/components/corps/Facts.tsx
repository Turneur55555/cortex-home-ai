import type { ReactNode } from "react";

interface Fact {
  label: string;
  detail?: ReactNode;
  value: ReactNode;
}

/** Des chiffres, un par ligne : leur nom, d'où ils viennent, leur valeur. */
export function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl>
      {facts.map(({ label, detail, value }) => (
        <div
          key={label}
          className="flex min-h-[50px] items-center justify-between gap-3 border-t border-white/[0.07] py-1.5 first:border-t-0"
        >
          <dt className="min-w-0 text-[14.5px] font-semibold">
            {label}
            {detail && (
              <span className="block text-[12.5px] font-normal leading-snug text-[#a3a3b3]">
                {detail}
              </span>
            )}
          </dt>
          <dd className="whitespace-nowrap font-card text-[25px] font-extrabold leading-none">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
