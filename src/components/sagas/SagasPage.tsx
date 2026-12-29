import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { HEADER_ICON, SAGA_PAGE, SagaHeader } from "@/components/sagas/SagaHeader";
import { SagaView } from "@/components/sagas/SagaView";
import { MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useBooks } from "@/hooks/useBooks";
import { KIND_WORDS } from "@/lib/books/kinds";
import { groupSagas } from "@/lib/books/sagas";
import { cn } from "@/lib/utils";

/**
 * « MES SAGAS » (demande de Nathan, 29/12/2026) : livres, séries, films et jeux, chacun sur son chemin.
 * La dernière touchée s'ouvre ; les autres sont au-dessus, d'une couverture. L'adresse porte le choix.
 */
export function SagasPage({
  chosen,
  onChoose,
}: {
  chosen: string | undefined;
  onChoose: (key: string) => void;
}) {
  const { data: rows, isLoading } = useBooks();
  const { sagas, alone } = useMemo(() => groupSagas(rows ?? []), [rows]);
  const saga = sagas.find(({ key }) => key === chosen) ?? sagas[0];

  return (
    <main className={SAGA_PAGE}>
      <SagaHeader title="Mes sagas" back={{ to: "/reglages" }}>
        <Link to="/sagas/ajouter" aria-label="Ajouter une saga" className={HEADER_ICON}>
          <Plus aria-hidden className="h-[22px] w-[22px]" />
        </Link>
      </SagaHeader>

      {isLoading ? (
        <Skeleton className="mt-5 h-[560px] w-full rounded-3xl" aria-busy="true" />
      ) : (
        <>
          {sagas.length > 1 && (
            <ul className="-mx-5 mt-4 flex gap-2.5 overflow-x-auto px-5 py-1 [scrollbar-width:none]">
              {sagas.map((other) => (
                <li key={other.key} className="shrink-0">
                  <button
                    type="button"
                    aria-label={other.title}
                    aria-pressed={other === saga}
                    onClick={() => onChoose(other.key)}
                    className={cn(
                      "block w-[62px] rounded-[8px] active:scale-95",
                      other === saga
                        ? "outline outline-2 outline-offset-2 outline-primary-glow"
                        : "opacity-60",
                    )}
                  >
                    <BookCover
                      src={other.rows.find(({ coverSrc }) => coverSrc)?.coverSrc ?? null}
                      title={other.title}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {saga && <SagaView key={saga.key} saga={saga} />}

          {sagas.length === 0 && (
            <div className="mt-10 text-center">
              <p className="font-card text-[40px] font-extrabold leading-none">
                Quelle saga suis-tu ?
              </p>
              <p className={`mx-auto mt-2 max-w-[270px] ${SOFT_TEXT}`}>
                Un livre, une série, un film ou un jeu : tu verras où tu en es et ce qui t'attend.
              </p>
              <Link to="/sagas/ajouter" className={cn(MAIN_BUTTON, "mt-5 h-12 px-6")}>
                Ajouter ma première
              </Link>
            </div>
          )}

          {alone.length > 0 && (
            <section className="mt-8">
              <h2 className="text-[19px] font-extrabold tracking-tight">Hors saga</h2>
              <ul className="mt-3 grid grid-cols-3 gap-x-3 gap-y-5">
                {alone.map((row) => (
                  <li key={row.id}>
                    <Link
                      to="/sagas/$id"
                      params={{ id: row.id }}
                      className="block active:opacity-80"
                    >
                      <BookCover src={row.coverSrc} title={row.title} author={row.author} />
                      <span className="mt-2 line-clamp-2 text-[13px] font-semibold leading-tight">
                        {row.title}
                      </span>
                      <span className="text-[12px] text-[#a3a3b3]">
                        {KIND_WORDS[row.kind].status[row.status]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
