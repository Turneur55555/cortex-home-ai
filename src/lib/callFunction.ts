import { supabase } from "@/integrations/supabase/client";

export class FunctionCallError extends Error {
  constructor(
    message: string,
    /** Code HTTP renvoyé par la fonction, absent si elle n'a pas répondu. */
    readonly status?: number,
  ) {
    super(message);
  }
}

/**
 * Appelle une fonction serveur et rend sa réponse. En cas d'échec, lève le message renvoyé par la
 * fonction, à défaut `fallbackMessage`, à défaut l'erreur technique.
 */
export async function callFunction<T>(
  name: string,
  body: object,
  fallbackMessage?: string,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const response = error.context as Response | undefined;
    const detail = await response?.json?.().then(
      (answer: { error?: string } | null) => answer?.error,
      () => undefined,
    );
    throw new FunctionCallError(detail || fallbackMessage || error.message, response?.status);
  }
  if (data?.error) throw new FunctionCallError(data.error);
  return data as T;
}
