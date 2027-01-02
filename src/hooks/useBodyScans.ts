import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useLastKnown } from "@/hooks/useLastKnown";
import { supabase } from "@/integrations/supabase/client";
import { SCANS_SHOWN, type BodyScan } from "@/lib/fitness/bodyScans";
import { writeLastKnown } from "@/lib/lastKnown";
import { openPdf } from "@/lib/pdf";

/** Les trois derniers scans, du plus ancien au plus récent : le dernier se lit à droite. */
export function useBodyScans() {
  const userId = useAuth().user?.id ?? null;
  return useQuery({
    ...useLastKnown<BodyScan[]>("body_scans"),
    queryKey: ["body_scans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("body_scans")
        .select("id, taken_at, figures, spots, documents(storage_path)")
        .order("taken_at", { ascending: false })
        .limit(SCANS_SHOWN);
      if (error) throw error;
      const scans = data
        .map(
          ({ id, taken_at, figures, spots, documents }): BodyScan => ({
            id,
            takenAt: taken_at,
            figures: figures as BodyScan["figures"],
            spots: spots as BodyScan["spots"],
            storagePath: documents.storage_path,
          }),
        )
        .reverse();
      if (userId) writeLastKnown(userId, "body_scans", scans);
      return scans;
    },
    // Le raccourci de l'iPhone peut envoyer un scan pendant que l'app attend derrière (`receive-scan`).
    refetchOnWindowFocus: true,
  });
}

/** Le PDF d'un scan, ouvert une fois pour tous ses chiffres. */
export function useScanPdf(storagePath: string) {
  return useQuery({
    queryKey: ["scan_pdf", storagePath],
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("pdf-documents").download(storagePath);
      if (error) throw error;
      return openPdf(data);
    },
    staleTime: Infinity,
    // Un document ouvert n'est pas une donnée : React Query ne doit ni le comparer, ni le copier.
    structuralSharing: false,
  });
}
