import { createFileRoute, redirect } from "@tanstack/react-router";
import { CorpsPage } from "@/components/corps/CorpsPage";
import { corpsSearchSchema, doorOfLegacyTab } from "@/lib/fitness/corpsSearch";

export const Route = createFileRoute("/_authenticated/corps")({
  head: () => ({
    meta: [
      { title: "Corps — ICORTEX" },
      {
        name: "description",
        content: "Ton corps, ses mesures, ton poids, ton énergie et tes compléments.",
      },
    ],
  }),
  validateSearch: corpsSearchSchema,
  beforeLoad: ({ search }) => {
    if (!search.onglet) return;
    throw redirect({
      to: "/corps",
      search: { ouvre: doorOfLegacyTab(search.onglet) },
      replace: true,
    });
  },
  component: Corps,
});

function Corps() {
  const { ouvre } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CorpsPage
      door={ouvre}
      onDoorClosed={() => void navigate({ search: {}, replace: true, resetScroll: false })}
    />
  );
}
