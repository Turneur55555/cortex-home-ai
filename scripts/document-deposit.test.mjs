import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * Le rangement d'un document (`deposit_document_analysis`) vit dans la base : ce test le joue sur un vrai
 * Postgres, en mémoire, avec la migration telle qu'elle est appliquée. Jusqu'au 02/01/2027, une pesée déjà
 * notée ce jour-là faisait écarter le rapport entier, et aucun test ne le voyait.
 */

const DIR = "supabase/migrations";
const SCANS = "20270102130000_body_scans.sql";
const read = (file) => readFileSync(`${DIR}/${file}`, "utf8");
/** La migration des scans, puis celles qui auraient redéfini le rangement depuis. */
const migrations = readdirSync(DIR)
  .sort()
  .filter(
    (file) =>
      file >= SCANS &&
      (file === SCANS || /function public\.deposit_document_analysis\(/i.test(read(file))),
  );

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const DAY = "2030-01-02";

/** Ce que Supabase fournit, et les tables que le rangement remplit : leurs seules colonnes utiles. */
const BEFORE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to public;
  create table auth.users (id uuid primary key);
  insert into auth.users values ('${ME}'), ('${OTHER}');
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table public.documents (
    id uuid primary key default gen_random_uuid(), user_id uuid not null,
    created_at timestamptz not null
  );
  create table public.body_tracking (
    id uuid primary key default gen_random_uuid(), user_id uuid not null, date date not null,
    weight float8 check (weight between 20 and 500), body_fat float8, muscle_mass float8,
    chest float8, waist float8, hips float8, neck float8, left_arm float8, right_arm float8,
    left_thigh float8, right_thigh float8, notes text, created_at timestamptz not null,
    source_document_id uuid references public.documents(id) on delete set null
  );
  alter table public.documents enable row level security;
  alter table public.body_tracking enable row level security;
  create policy own on public.documents to authenticated using (auth.uid() = user_id);
  create policy own on public.body_tracking to authenticated using (auth.uid() = user_id);
`;

let db;
const rows = async (sql, params) => (await db.query(sql, params)).rows;
const as = async (role, uid, work) => {
  await db.exec(`set role ${role}; select set_config('test.uid', '${uid ?? ""}', false);`);
  try {
    return await work();
  } finally {
    await db.exec("reset role");
  }
};
const deposit = async (documentId, modules, role = "authenticated", uid = ME) => {
  const [{ report }] = await as(role, uid, () =>
    rows("select public.deposit_document_analysis($1, $2) as report", [
      documentId,
      JSON.stringify(modules),
    ]),
  );
  return report;
};
const newDocument = async (sentAt = `${DAY}T10:00Z`) => {
  const sql = "insert into documents (user_id, created_at) values ($1, $2) returning id";
  return (await rows(sql, [ME, sentAt]))[0].id;
};
/** Une mesure notée autrement : la balance, ou la main. */
const note = (field, value, at) =>
  rows(`insert into body_tracking (user_id, date, ${field}, created_at) values ($1, $2, $3, $4)`, [
    ME,
    DAY,
    value,
    `${DAY}T${at}Z`,
  ]);
const report = (figures) => ({
  scan: [{ taken_at: `${DAY} 09:15:30`, figures, spots: {} }],
  body: [{ date: DAY, ...figures }],
});
const measures = (field) =>
  rows(
    `select ${field} as value from body_tracking where ${field} is not null order by created_at`,
  ).then((found) => found.map(({ value }) => value));

beforeAll(async () => {
  db = new PGlite();
  await db.exec(BEFORE);
  // Deux fois : une migration doit pouvoir se rejouer.
  for (const file of [...migrations, ...migrations]) await db.exec(read(file));
}, 60_000);
beforeEach(() => db.exec("truncate documents, body_tracking, body_scans, scan_links cascade"));
afterAll(() => db.close());

describe("un rapport du scanner ne se refuse plus", () => {
  it("la balance garde son poids, tout le reste se range", async () => {
    await note("weight", 80, "09:00");
    const figures = { weight: 80.4, waist: 90, neck: 38, muscle_mass: 60 };
    const { scan, body } = await deposit(await newDocument(), report(figures));
    expect(scan.written).toHaveLength(1);
    expect(body.written).toMatchObject([{ date: DAY, count: 3 }]);
    expect(body.skipped.map(({ reason }) => reason)).toEqual([
      "Poids lu (80,4 kg) mis de côté : tu as déjà 80 kg ce jour-là.",
    ]);
    expect(await measures("weight")).toEqual([80]);
    expect(await measures("waist")).toEqual([90]);
    // Le tableau des scans, lui, garde le poids du rapport.
    expect((await rows("select figures from body_scans"))[0].figures).toEqual(figures);
  });

  it("sans pesée ce jour-là, le poids du rapport sert", async () => {
    const { body } = await deposit(await newDocument(), report({ weight: 80.4 }));
    expect(body.skipped).toEqual([]);
    expect(await measures("weight")).toEqual([80.4]);
  });

  it("le relire ne double rien et garde une correction faite à la main", async () => {
    const id = await newDocument();
    await deposit(id, report({ waist: 90, neck: 38 }));
    await rows("update body_tracking set waist = 89");
    const { scan, body } = await deposit(id, report({ waist: 90, neck: 38, hips: 100 }));
    expect(scan.written).toHaveLength(1);
    expect(body.written).toMatchObject([{ count: 1 }]);
    expect(await measures("waist")).toEqual([89]);
    expect(await measures("hips")).toEqual([100]);
    expect(await rows("select id from body_scans")).toHaveLength(1);
  });

  it("une mesure notée à la main après l'envoi reste la dernière", async () => {
    const id = await newDocument(`${DAY}T10:00Z`);
    await note("waist", 84, "12:00");
    await deposit(id, report({ waist: 88 }));
    expect(await measures("waist")).toEqual([88, 84]);
  });

  it("effacer le PDF retire son scan, les mesures restent", async () => {
    const id = await newDocument();
    await deposit(id, report({ waist: 90 }));
    await rows("delete from documents where id = $1", [id]);
    expect(await rows("select id from body_scans")).toEqual([]);
    expect(await measures("waist")).toEqual([90]);
  });
});

describe("qui a le droit de ranger", () => {
  it("le serveur, pour le propriétaire du document", async () => {
    await deposit(await newDocument(), report({ waist: 90 }), "service_role", null);
    expect(await rows("select user_id from body_scans")).toEqual([{ user_id: ME }]);
  });

  it("personne d'autre : ni un autre compte, ni sans session", async () => {
    const id = await newDocument();
    await expect(deposit(id, report({}), "authenticated", OTHER)).rejects.toThrow("introuvable");
    await expect(deposit(id, report({}), "anon", null)).rejects.toThrow("permission denied");
    await deposit(id, report({ waist: 90 }));
    expect(await as("authenticated", OTHER, () => rows("select id from body_scans"))).toEqual([]);
  });
});

describe("les adresses des raccourcis", () => {
  const link = (letter, owner = ME) =>
    as("authenticated", ME, () =>
      rows("insert into scan_links (key_hash, user_id) values ($1, $2)", [
        letter.repeat(64),
        owner,
      ]),
    );

  it("un compte peut en avoir plusieurs, et ne voit que les siennes", async () => {
    await link("a");
    await link("b");
    const seenBy = (uid) =>
      as("authenticated", uid, () => rows("select key_hash from scan_links")).then(
        (found) => found.length,
      );
    expect([await seenBy(ME), await seenBy(OTHER)]).toEqual([2, 0]);
    await expect(link("c", OTHER)).rejects.toThrow("row-level security");
  });
});
