import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { Suspense, useEffect, useState } from "react";
import { installErrorLogger, logError } from "@/lib/error-logger";
import { registerServiceWorker } from "@/lib/pwa/registerServiceWorker";
import { installKeyboardInsetVariable } from "@/lib/pwa/keyboardInset";
import { GlobalErrorBoundary } from "@/components/global-error-boundary";
import { LoadingScreen } from "@/components/loading-screen";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page introuvable</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Cette page n'existe pas ou n'existe plus.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  const [supportId, setSupportId] = useState<string | null>(null);

  useEffect(() => {
    logError(
      {
        level: "error",
        message: (error instanceof Error && error.message) || "Route error",
        stack: (error instanceof Error && error.stack) || null,
        context: { boundary: "route" },
      },
      { silent: true },
    ).then((id) => setSupportId(id));
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Cette page ne s'est pas chargée
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Un problème est survenu de notre côté. Réessaie, ou retourne à l'accueil.
        </p>
        {supportId && (
          <p className="mt-3 text-xs text-muted-foreground">
            ID de support :{" "}
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(supportId)}
              className="font-mono text-foreground underline-offset-2 hover:underline"
              title="Cliquer pour copier"
            >
              {supportId}
            </button>
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Réessayer
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Retour à l'accueil
          </a>
        </div>
      </div>
    </div>
  );
}

const IOS_SPLASH_SCREENS = [
  { width: 402, height: 874 },
  { width: 440, height: 956 },
  { width: 420, height: 912 },
  { width: 393, height: 852 },
] as const;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#0d0d14" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "ICORTEX" },
      { title: "ICORTEX" },
      {
        name: "description",
        content:
          "ICORTEX — plateforme premium de fitness et nutrition propulsée par l'IA. La performance commence ici.",
      },
      { name: "author", content: "ICORTEX" },
      { property: "og:title", content: "ICORTEX — La performance commence ici." },
      {
        property: "og:description",
        content:
          "Plateforme premium de fitness et nutrition propulsée par l'IA : entraînement, nutrition, récupération et progression.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@ICORTEX" },
      { name: "twitter:title", content: "ICORTEX — La performance commence ici." },
      {
        name: "twitter:description",
        content:
          "Plateforme premium de fitness et nutrition propulsée par l'IA : entraînement, nutrition, récupération et progression.",
      },
      {
        property: "og:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/c56feb7b-5013-4cff-b123-4abf943d0833/id-preview-dab94316--2c9444e5-f2d2-4c68-9566-e9e8569dc37a.lovable.app-1778441430327.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/c56feb7b-5013-4cff-b123-4abf943d0833/id-preview-dab94316--2c9444e5-f2d2-4c68-9566-e9e8569dc37a.lovable.app-1778441430327.png",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      // Écrans de démarrage de la PWA installée (écran d'accueil iOS) : sans
      // eux, iOS affiche un écran vide le temps du chargement. Un par
      // résolution logique (iPhone 17 / 17 Pro, 17 Pro Max, Air, 15–16 Pro).
      ...IOS_SPLASH_SCREENS.map(({ width, height }) => ({
        rel: "apple-touch-startup-image",
        href: `/splash/iphone-${width}x${height}.png`,
        media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)`,
      })),
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <HeadContent />
      </head>
      <body>
        <noscript>
          <div
            style={{
              minHeight: "100vh",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "2rem",
              backgroundColor: "#0d0d14",
              color: "#f5f4f7",
              fontFamily: "system-ui, sans-serif",
              textAlign: "center",
            }}
          >
            <p>
              ICORTEX nécessite JavaScript pour fonctionner. Veuillez l'activer dans votre
              navigateur.
            </p>
          </div>
        </noscript>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    installErrorLogger();
    registerServiceWorker();
    // iPhone : publie la hauteur du clavier (--keyboard-inset) pour que les
    // feuilles du bas remontent au-dessus de lui au lieu d'être masquées.
    return installKeyboardInsetVariable();
  }, []);

  return (
    <GlobalErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={<LoadingScreen />}>
          <Outlet />
        </Suspense>
        <Toaster theme="dark" position="top-center" richColors closeButton />
        {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
      </QueryClientProvider>
    </GlobalErrorBoundary>
  );
}
