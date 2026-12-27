import { useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { readLastKnown } from "@/lib/lastKnown";

/**
 * Options `useQuery` d'une lecture sans store local : elle montre d'emblée sa dernière réponse, gardée
 * sur l'appareil par `writeLastKnown`, puis la relecture la remplace (`lib/lastKnown.ts`).
 */
export function useLastKnown<T>(name: string): { initialData?: T; initialDataUpdatedAt?: number } {
  const userId = useAuth().user?.id ?? null;
  return useMemo(() => {
    const known = readLastKnown<T>(userId, name);
    return known ? { initialData: known.data, initialDataUpdatedAt: known.updatedAt } : {};
  }, [userId, name]);
}
