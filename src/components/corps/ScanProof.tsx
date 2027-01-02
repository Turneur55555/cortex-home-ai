import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { CARD_SURFACE, SOFT_BUTTON } from "@/components/shared/noteStyles";
import { useDocumentUrl } from "@/hooks/use-documents";
import { useScanPdf } from "@/hooks/useBodyScans";
import { writtenDay } from "@/lib/dates";
import {
  figureWithUnit,
  proofFrame,
  scanDate,
  type BodyScan,
  type ScanRow,
} from "@/lib/fitness/bodyScans";
import { drawPageFrame, type PageFrame } from "@/lib/pdf";
import { cn } from "@/lib/utils";

const percent = (share: number) => `${share * 100}%`;
/** L'air laissé autour du chiffre entouré, en points. */
const RING = 2.5;

/** Un chiffre, là où le PDF l'écrit : on vérifie de ses yeux que l'app a bien lu. */
export function ScanProof({ scan, row }: { scan: BodyScan; row: ScanRow }) {
  const pdf = useScanPdf(scan.storagePath);
  const link = useDocumentUrl(scan.storagePath);
  const [unreadable, setUnreadable] = useState(false);
  const spot = scan.spots[row.figure]!;
  const [page, left, top, width, height] = spot;
  const frame = proofFrame(row.figure, spot);
  const day = writtenDay(scanDate(scan), { day: "numeric", month: "long" });
  return (
    <section aria-label={`${row.name} dans le PDF`} className={cn(CARD_SURFACE, "p-2.5")}>
      <div
        className="relative overflow-hidden rounded-[14px] bg-white"
        style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
      >
        {pdf.data && !unreadable ? (
          <>
            <PageExtract pdf={pdf.data} page={page} frame={frame} onFail={setUnreadable} />
            <span
              aria-hidden
              className="absolute rounded-[7px] border-2 border-primary"
              style={{
                left: percent((left - RING - frame.left) / frame.width),
                top: percent((top - RING - frame.top) / frame.height),
                width: percent((width + 2 * RING) / frame.width),
                height: percent((height + 2 * RING) / frame.height),
              }}
            />
          </>
        ) : (
          <p
            role="status"
            className="absolute inset-0 flex items-center justify-center text-[12.5px] font-semibold text-[#55545f]"
          >
            {pdf.isError || unreadable
              ? "Le PDF ne s'ouvre pas. Vérifie ta connexion."
              : "Ouverture du PDF…"}
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center gap-3 px-1.5">
        <p className="min-w-0 flex-1 text-[13.5px] font-bold leading-tight">
          {row.name}, {day}
          {"\u00a0"}: {figureWithUnit(scan.figures[row.figure]!, row)}
          <span className="block text-[12px] font-normal text-[#a9a9b8]">
            Lu page {page} du PDF
          </span>
        </p>
        {link.data && (
          <a
            href={`${link.data}#page=${page}`}
            target="_blank"
            rel="noopener noreferrer"
            className={SOFT_BUTTON}
          >
            Ouvrir
          </a>
        )}
      </div>
    </section>
  );
}

/** Ce morceau de page, dessiné à la largeur de la carte. */
function PageExtract({
  pdf,
  page,
  frame: { left, top, width, height },
  onFail,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  frame: PageFrame;
  onFail: (failed: true) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const drawing = new AbortController();
    const frame = { left, top, width, height };
    drawPageFrame(pdf, page, frame, canvas.current!, drawing.signal).catch((error) => {
      console.error("[scans] page illisible", error);
      onFail(true);
    });
    return () => drawing.abort();
  }, [pdf, page, left, top, width, height, onFail]);
  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" />;
}
