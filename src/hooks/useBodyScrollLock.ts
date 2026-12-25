import { useEffect } from "react";

let locks = 0;
let unlocked = "";

/**
 * Tant qu'un écran qui l'appelle est ouvert, la page du dessous ne défile plus.
 * Les verrous se comptent : deux écrans superposés peuvent se fermer dans n'importe quel ordre
 * (toute la séance se démonte d'un coup à la fin) sans laisser la page bloquée.
 */
export function useBodyScrollLock() {
  useEffect(() => {
    if (locks === 0) {
      unlocked = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    locks += 1;
    return () => {
      locks -= 1;
      if (locks === 0) document.body.style.overflow = unlocked;
    };
  }, []);
}
