import type { ReactNode } from "react";

interface AppShellProps {
  children: ReactNode;
}

/**
 * Mobile-first container, max-width 430px centered, with ambient glow.
 *
 * Point unique par lequel TOUT écran authentifié passe (Outlet + BottomNav) : le halo, le grain de
 * matériau et l'éclat de lumière y sont posés une seule fois, jamais dupliqués carte par carte.
 */
export function AppShell({ children }: AppShellProps) {
  return (
    <div className="relative min-h-dvh w-full bg-background">
      {/* Halo ambiant, en haut */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 h-[500px] bg-gradient-glow animate-halo-breathe"
      />
      {/* Grain de matériau — sur tout le viewport, très discret */}
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-material-grain" />
      {/* Éclat de lumière — un passage diagonal */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -inset-y-1/4 -inset-x-1/2 light-glint-layer" />
      </div>
      <div
        className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col"
        style={{
          // Hauteur réelle de la barre de nav (publiée par BottomNav via
          // ResizeObserver, safe area déjà incluse) + marge pour qu'aucun
          // bouton flottant (FAB) ni carte ne passe jamais dessous, sur
          // aucun appareil (avec ou sans Dynamic Island / home indicator).
          // Le repli (5.75rem) ne sert qu'avant le tout premier paint.
          paddingBottom: "calc(var(--bottom-nav-height, 5.75rem) + 6rem)",
        }}
      >
        {children}
      </div>
    </div>
  );
}
