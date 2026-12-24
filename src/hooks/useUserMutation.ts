import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

interface UserMutationOptions<TInput, TResult> {
  /** Message de confirmation. */
  success?: string | ((result: TResult, input: TInput) => string);
  /** Message d'erreur, celui de l'exception par défaut. */
  errorMessage?: (error: Error) => string;
  /** Caches à relire après succès. */
  invalidates?: readonly QueryKey[] | ((result: TResult, input: TInput) => readonly QueryKey[]);
  /** Autre effet du succès, avant la relecture des caches. */
  onSuccess?: (result: TResult, input: TInput, userId: string | undefined) => void;
  /** Cache mis à jour sans attendre l'écriture, rétabli si elle échoue, relu dans tous les cas. */
  optimistic?: {
    queryKey: QueryKey | ((input: TInput) => QueryKey);
    update: (cached: never, input: TInput) => unknown;
  };
}

/** Écriture de l'utilisateur connecté : erreur affichée, caches concernés relus après succès. */
export function useUserMutation<TInput = void, TResult = void>(
  run: (userId: string, input: TInput) => Promise<TResult>,
  {
    success,
    errorMessage = (error) => error.message,
    invalidates = [],
    onSuccess,
    optimistic,
  }: UserMutationOptions<TInput, TResult> = {},
) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: TInput) => {
      if (!user) throw new Error("Non authentifié");
      return run(user.id, input);
    },
    onMutate: async (input) => {
      if (!optimistic) return undefined;
      const queryKey =
        typeof optimistic.queryKey === "function"
          ? optimistic.queryKey(input)
          : optimistic.queryKey;
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData(queryKey);
      if (previous) qc.setQueryData(queryKey, optimistic.update(previous as never, input));
      return { queryKey, previous };
    },
    onSuccess: (result, input) => {
      onSuccess?.(result, input, user?.id);
      if (success) toast.success(typeof success === "string" ? success : success(result, input));
      const keys = typeof invalidates === "function" ? invalidates(result, input) : invalidates;
      for (const queryKey of keys) qc.invalidateQueries({ queryKey });
    },
    onError: (error: Error, _input, context) => {
      if (context?.previous) qc.setQueryData(context.queryKey, context.previous);
      toast.error(errorMessage(error));
    },
    onSettled: (_result, _error, _input, context) => {
      if (context) qc.invalidateQueries({ queryKey: context.queryKey });
    },
  });
}
