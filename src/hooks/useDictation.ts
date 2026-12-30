import { useEffect, useRef, useState } from "react";

// Absente de certains navigateurs, et parfois d'une app posée sur l'écran d'accueil : la saisie au clavier
// reste alors le seul moyen (le clavier de l'iPhone a son propre micro).
const recognitionApi = () =>
  typeof window === "undefined"
    ? undefined
    : (window.SpeechRecognition ?? window.webkitSpeechRecognition);

/**
 * Écouter une phrase. Elle s'arrête au premier silence, ou quand on le lui dit ; `onHeard` reçoit alors tout ce
 * qui a été dit. `onDeaf` : le micro n'est pas disponible ici. `startsNow` : l'écran s'est ouvert pour parler, et
 * Safari n'accorde le micro que dans l'élan du toucher qui l'a ouvert.
 */
export function useDictation(
  onHeard: (text: string) => void,
  onDeaf: () => void,
  startsNow = false,
) {
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const current = useRef<SpeechRecognition | null>(null);
  const handlers = useRef({ onHeard, onDeaf });
  handlers.current = { onHeard, onDeaf };

  const start = () => {
    const Recognition = recognitionApi();
    if (!Recognition) return handlers.current.onDeaf();
    if (current.current) return;
    const recognition = new Recognition();
    recognition.lang = "fr-FR";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    let said = "";
    let isDeaf = false;
    recognition.onstart = () => setListening(true);
    recognition.onresult = (event) => {
      said = Array.from({ length: event.results.length }, (_, i) => event.results[i][0].transcript)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      setText(said);
    };
    recognition.onerror = (event) => {
      isDeaf = event.error !== "aborted" && event.error !== "no-speech";
    };
    // Safari n'annonce pas toujours un résultat « final » : c'est la fin de l'écoute qui compte.
    recognition.onend = () => {
      if (current.current !== recognition) return;
      current.current = null;
      setListening(false);
      if (said) handlers.current.onHeard(said);
      else if (isDeaf) handlers.current.onDeaf();
    };
    current.current = recognition;
    setText("");
    try {
      recognition.start();
    } catch {
      current.current = null;
      handlers.current.onDeaf();
    }
  };

  const opening = useRef(startsNow ? start : null);
  useEffect(() => {
    opening.current?.();
    return () => {
      const recognition = current.current;
      current.current = null;
      recognition?.abort();
    };
  }, []);

  return { listening, text, start, stop: () => current.current?.stop() };
}
