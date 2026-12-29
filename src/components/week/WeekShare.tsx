import { Loader2, Share2 } from "lucide-react";
import { Row } from "@/components/shared/Rows";
import { ShareExportFrame, EXPORT_HEIGHT, EXPORT_WIDTH } from "@/components/share/ShareExportFrame";
import { useShareImage } from "@/components/share/useShareImage";
import { WeekShareCard } from "@/components/week/WeekShareCard";
import type { HeatedFamily } from "@/lib/fitness/weekBoard";
import type { WeeklyReport } from "@/lib/fitness/weeklyReport";
import { weekShareCopy } from "@/lib/share/shareCopy";

/** G28 — « Partager ma semaine » : la ligne des Chroniques, et le nœud d'export hors écran. */
export function WeekShare({
  report,
  families,
}: {
  report: WeeklyReport;
  families: readonly HeatedFamily[];
}) {
  const { exportRef, busy, run } = useShareImage();
  const share = () =>
    void run({ ...weekShareCopy(report), width: EXPORT_WIDTH, height: EXPORT_HEIGHT });

  return (
    <>
      <Row
        icon={busy !== null ? Loader2 : Share2}
        title={busy !== null ? "Création de l'image" : "Partager ma semaine"}
        onClick={share}
      />
      <ShareExportFrame exportRef={exportRef}>
        <WeekShareCard report={report} families={families} />
      </ShareExportFrame>
    </>
  );
}
