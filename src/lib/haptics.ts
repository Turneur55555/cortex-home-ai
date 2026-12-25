const KEY = "icortex:haptics-enabled";

/** Vibrations activées par défaut (comportement historique inchangé). */
export function isHapticsEnabled(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    return v == null ? true : v === "1";
  } catch {
    return true;
  }
}

/** Vibration courte de confirmation — respecte le réglage « Vibrations » du profil. */
export function vibrate(pattern: number | number[]): void {
  if (!isHapticsEnabled()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* non pris en charge */
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KEY, enabled ? "1" : "0");
  } catch {
    /* noop */
  }
}
