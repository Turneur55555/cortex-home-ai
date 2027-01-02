-- Scans du corps : un rapport Visbody se range en entier, et plus rien ne le refuse.
--
-- Jusqu'ici, une mesure déjà notée ce jour-là faisait écarter le rapport entier. Depuis que la balance
-- envoie une pesée chaque matin, tout PDF du jour était donc refusé (constaté le 02/01/2027). Désormais
-- la journée se complète, et seul le poids du document cède la place à celui de la balance.

-- ── 1. Les chiffres du rapport, tels que le PDF les écrit ──────────────────
create table if not exists public.body_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Un scan suit son PDF, qui en est la preuve : effacer le fichier le retire du tableau.
  document_id uuid not null references public.documents(id) on delete cascade,
  -- L'heure imprimée sur le rapport, celle de l'appareil : elle n'a pas de fuseau.
  taken_at timestamp not null,
  -- { "waist": 95, … } : les noms sont ceux de `_shared/visbody.ts`.
  figures jsonb not null check (jsonb_typeof(figures) = 'object'),
  -- { "waist": [page, gauche, haut, largeur, hauteur], … } : où chaque chiffre est écrit, en points.
  spots jsonb not null check (jsonb_typeof(spots) = 'object'),
  created_at timestamptz not null default now(),
  unique (user_id, taken_at)
);
create index if not exists idx_body_scans_document on public.body_scans(document_id);

alter table public.body_scans enable row level security;
revoke all on public.body_scans from anon;

drop policy if exists "Users manage own body scans" on public.body_scans;
create policy "Users manage own body scans" on public.body_scans
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ── 2. Les adresses où un raccourci iPhone envoie un scan ──────────────────
-- Comme pour les pesées, la base ne garde que l'empreinte de la clé. Mais un compte peut avoir plusieurs
-- adresses : en créer une sur un autre appareil n'éteint pas celle d'un raccourci déjà installé.
create table if not exists public.scan_links (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  last_received_at timestamptz,
  last_message text check (char_length(last_message) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists idx_scan_links_user on public.scan_links(user_id);

alter table public.scan_links enable row level security;
revoke all on public.scan_links from anon;

drop policy if exists "Users manage own scan links" on public.scan_links;
create policy "Users manage own scan links" on public.scan_links
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ── 3. Le dépôt d'un document ──────────────────────────────────────────────
-- Changent : l'appel du serveur, le bloc `scan` et le bloc `body`. Le reste est repris tel quel de
-- 20260723160000_document_deposit_pipeline.sql.
create or replace function public.deposit_document_analysis(
  p_document_id uuid,
  p_modules jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_doc_owner uuid;
  v_sent_at timestamptz;
  v_report jsonb := '{}'::jsonb;
  v_item jsonb;
  v_ex jsonb;
  v_new_id uuid;
  v_existing_id uuid;
  v_supp_id uuid;
  v_tmpl_id uuid;
  v_written jsonb;
  v_skipped jsonb;
  -- Le bloc `body` : ce que le document apporte, ce que la journée disait, ce que sa ligne dit déjà.
  v_measure_fields constant text[] := array[
    'weight', 'body_fat', 'muscle_mass', 'chest', 'waist', 'hips', 'neck',
    'left_arm', 'right_arm', 'left_thigh', 'right_thigh', 'notes'
  ];
  v_date date;
  v_measures jsonb;
  v_day jsonb;
  v_own jsonb;
begin
  select user_id, created_at into v_doc_owner, v_sent_at
    from public.documents where id = p_document_id;
  if v_doc_owner is null then
    raise exception 'Document introuvable';
  end if;
  -- `receive-scan` n'a pas de session : le serveur range pour le propriétaire du document.
  if v_user_id is null and current_user = 'service_role' then
    v_user_id := v_doc_owner;
  end if;
  if v_user_id is null then
    raise exception 'Non authentifié';
  end if;
  if v_doc_owner <> v_user_id then
    raise exception 'Accès non autorisé';
  end if;

  -- ── body_scans : tous les chiffres du rapport, sans rien écarter ────────
  if p_modules ? 'scan' then
    v_written := '[]'::jsonb;
    v_skipped := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(p_modules->'scan') loop
      begin
        insert into public.body_scans (user_id, document_id, taken_at, figures, spots)
        values (
          v_user_id, p_document_id, (v_item->>'taken_at')::timestamp,
          v_item->'figures', v_item->'spots'
        )
        -- Le même rapport renvoyé ou relu : la dernière lecture remplace la précédente.
        on conflict (user_id, taken_at) do update
          set document_id = excluded.document_id,
              figures = excluded.figures,
              spots = excluded.spots
        returning id into v_new_id;
        v_written := v_written || jsonb_build_object('id', v_new_id, 'taken_at', v_item->>'taken_at');
      exception when others then
        v_skipped := v_skipped || jsonb_build_object('reason', sqlerrm, 'item', v_item);
      end;
    end loop;
    v_report := v_report || jsonb_build_object('scan', jsonb_build_object('written', v_written, 'skipped', v_skipped));
  end if;

  -- ── body_tracking : la journée se complète, elle ne se refuse plus ──────
  if p_modules ? 'body' then
    v_written := '[]'::jsonb;
    v_skipped := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(p_modules->'body') loop
      begin
        if (v_item->>'date') is null then
          v_skipped := v_skipped || jsonb_build_object('reason', 'date manquante', 'item', v_item);
          continue;
        end if;
        v_date := (v_item->>'date')::date;

        select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_measures
          from jsonb_each(v_item)
          where key = any (v_measure_fields) and value not in ('null'::jsonb, '""'::jsonb);

        -- Ce que la journée dit sans ce document : la dernière valeur de chaque mesure.
        select coalesce(jsonb_object_agg(known.key, known.value order by b.created_at), '{}'::jsonb)
          into v_day
          from public.body_tracking b, jsonb_each(to_jsonb(b)) known
          where b.user_id = v_user_id and b.date = v_date
            and b.source_document_id is distinct from p_document_id
            and known.value <> 'null'::jsonb;

        if v_measures ? 'weight' and v_day ? 'weight' then
          if v_measures->'weight' <> v_day->'weight' then
            v_skipped := v_skipped || jsonb_build_object(
              'reason', format(
                'Poids lu (%s kg) mis de côté : tu as déjà %s kg ce jour-là.',
                replace(v_measures->>'weight', '.', ','), replace(v_day->>'weight', '.', ',')
              ),
              'date', v_date
            );
          end if;
          v_measures := v_measures - 'weight';
        end if;

        select b.id, jsonb_strip_nulls(to_jsonb(b)) into v_existing_id, v_own
          from public.body_tracking b
          where b.user_id = v_user_id and b.date = v_date and b.source_document_id = p_document_id
          order by b.created_at
          limit 1;

        -- Reste le nouveau : ni déjà noté à l'identique, ni déjà sur la ligne de ce document, où une
        -- valeur corrigée à la main survit à une relecture.
        select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_measures
          from jsonb_each(v_measures)
          where v_day->key is distinct from value
            and not coalesce(v_own, '{}'::jsonb) ? key;
        if v_measures = '{}'::jsonb then
          continue;
        end if;

        if v_existing_id is null then
          -- Datée de l'envoi du document : une valeur corrigée à la main ensuite reste la dernière.
          insert into public.body_tracking (
            user_id, date, source_document_id, created_at, weight, body_fat, muscle_mass,
            chest, waist, hips, neck, left_arm, right_arm, left_thigh, right_thigh, notes
          )
          select
            v_user_id, v_date, p_document_id, v_sent_at, m.weight, m.body_fat, m.muscle_mass,
            m.chest, m.waist, m.hips, m.neck, m.left_arm, m.right_arm, m.left_thigh, m.right_thigh, m.notes
          from jsonb_populate_record(null::public.body_tracking, v_measures) m
          returning id into v_existing_id;
        else
          update public.body_tracking b set
            weight = coalesce(b.weight, m.weight),
            body_fat = coalesce(b.body_fat, m.body_fat),
            muscle_mass = coalesce(b.muscle_mass, m.muscle_mass),
            chest = coalesce(b.chest, m.chest),
            waist = coalesce(b.waist, m.waist),
            hips = coalesce(b.hips, m.hips),
            neck = coalesce(b.neck, m.neck),
            left_arm = coalesce(b.left_arm, m.left_arm),
            right_arm = coalesce(b.right_arm, m.right_arm),
            left_thigh = coalesce(b.left_thigh, m.left_thigh),
            right_thigh = coalesce(b.right_thigh, m.right_thigh),
            notes = coalesce(b.notes, m.notes)
          from jsonb_populate_record(null::public.body_tracking, v_measures) m
          where b.id = v_existing_id;
        end if;

        v_written := v_written || jsonb_build_object(
          'id', v_existing_id, 'date', v_date,
          'count', (select count(*) from jsonb_object_keys(v_measures))
        );
      exception when others then
        v_skipped := v_skipped || jsonb_build_object('reason', sqlerrm, 'item', v_item);
      end;
    end loop;
    v_report := v_report || jsonb_build_object('body', jsonb_build_object('written', v_written, 'skipped', v_skipped));
  end if;

  -- ── nutrition ────────────────────────────────────────────────────────
  if p_modules ? 'nutrition' then
    v_written := '[]'::jsonb;
    v_skipped := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(p_modules->'nutrition') loop
      begin
        if (v_item->>'date') is null or (v_item->>'name') is null then
          v_skipped := v_skipped || jsonb_build_object('reason', 'date ou nom manquant', 'item', v_item);
          continue;
        end if;

        select id into v_existing_id from public.nutrition
          where user_id = v_user_id
            and date = (v_item->>'date')::date
            and coalesce(meal, '') = coalesce(v_item->>'meal', '')
            and lower(name) = lower(v_item->>'name')
          limit 1;
        if v_existing_id is not null then
          v_skipped := v_skipped || jsonb_build_object(
            'reason', 'doublon : entrée identique déjà présente ce jour-là', 'name', v_item->>'name'
          );
          continue;
        end if;

        insert into public.nutrition (
          user_id, date, meal, name, calories, proteins, carbs, fats, source_document_id
        ) values (
          v_user_id,
          (v_item->>'date')::date,
          v_item->>'meal',
          v_item->>'name',
          (v_item->>'calories')::integer,
          (v_item->>'proteins')::double precision,
          (v_item->>'carbs')::double precision,
          (v_item->>'fats')::double precision,
          p_document_id
        ) returning id into v_new_id;

        v_written := v_written || jsonb_build_object('id', v_new_id, 'name', v_item->>'name');
      exception when others then
        v_skipped := v_skipped || jsonb_build_object('reason', sqlerrm, 'item', v_item);
      end;
    end loop;
    v_report := v_report || jsonb_build_object('nutrition', jsonb_build_object('written', v_written, 'skipped', v_skipped));
  end if;

  -- ── supplements (+ supplement_logs si une prise datée est identifiable) ─
  if p_modules ? 'supplements' then
    v_written := '[]'::jsonb;
    v_skipped := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(p_modules->'supplements') loop
      begin
        if (v_item->>'name') is null then
          v_skipped := v_skipped || jsonb_build_object('reason', 'nom manquant', 'item', v_item);
          continue;
        end if;

        v_supp_id := null;
        select id into v_supp_id from public.supplements
          where user_id = v_user_id and lower(name) = lower(v_item->>'name')
          limit 1;

        if v_supp_id is null then
          insert into public.supplements (user_id, name, dosage, unit, notes, source_document_id)
          values (v_user_id, v_item->>'name', v_item->>'dosage', v_item->>'unit', nullif(v_item->>'notes', ''), p_document_id)
          returning id into v_supp_id;
          v_written := v_written || jsonb_build_object('id', v_supp_id, 'name', v_item->>'name', 'table', 'supplements');
        else
          v_skipped := v_skipped || jsonb_build_object(
            'reason', 'doublon : complément déjà existant', 'name', v_item->>'name'
          );
        end if;

        if (v_item->>'taken_date') is not null then
          v_new_id := null;
          insert into public.supplement_logs (user_id, supplement_id, date, taken, source_document_id)
          values (v_user_id, v_supp_id, (v_item->>'taken_date')::date, true, p_document_id)
          on conflict (user_id, supplement_id, date) do nothing
          returning id into v_new_id;
          if v_new_id is not null then
            v_written := v_written || jsonb_build_object('id', v_new_id, 'table', 'supplement_logs', 'date', v_item->>'taken_date');
          else
            v_skipped := v_skipped || jsonb_build_object(
              'reason', 'doublon : prise déjà enregistrée ce jour-là', 'name', v_item->>'name', 'date', v_item->>'taken_date'
            );
          end if;
        end if;
      exception when others then
        v_skipped := v_skipped || jsonb_build_object('reason', sqlerrm, 'item', v_item);
      end;
    end loop;
    v_report := v_report || jsonb_build_object('supplements', jsonb_build_object('written', v_written, 'skipped', v_skipped));
  end if;

  -- ── fitness : programme scanné → modèle (workout_templates), jamais une
  --    séance loggée automatiquement (voir consigne produit) ──────────────
  if p_modules ? 'fitness_template' then
    v_written := '[]'::jsonb;
    v_skipped := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(
      case jsonb_typeof(p_modules->'fitness_template')
        when 'array' then p_modules->'fitness_template'
        else jsonb_build_array(p_modules->'fitness_template')
      end
    ) loop
      begin
        if (v_item->>'name') is null then
          v_skipped := v_skipped || jsonb_build_object('reason', 'nom de programme manquant', 'item', v_item);
          continue;
        end if;

        select id into v_existing_id from public.workout_templates
          where user_id = v_user_id and lower(name) = lower(v_item->>'name')
          limit 1;
        if v_existing_id is not null then
          v_skipped := v_skipped || jsonb_build_object(
            'reason', 'doublon : modèle de séance déjà existant', 'name', v_item->>'name'
          );
          continue;
        end if;

        insert into public.workout_templates (user_id, name, source_document_id)
        values (v_user_id, v_item->>'name', p_document_id)
        returning id into v_tmpl_id;

        for v_ex in select * from jsonb_array_elements(coalesce(v_item->'exercises', '[]'::jsonb)) loop
          insert into public.workout_template_exercises (
            template_id, user_id, name, position, default_sets, default_reps, default_weight, notes
          ) values (
            v_tmpl_id, v_user_id, v_ex->>'name',
            coalesce((v_ex->>'position')::smallint, 0),
            (v_ex->>'sets')::smallint,
            (v_ex->>'reps')::smallint,
            (v_ex->>'weight')::numeric,
            nullif(v_ex->>'notes', '')
          );
        end loop;

        v_written := v_written || jsonb_build_object('id', v_tmpl_id, 'name', v_item->>'name');
      exception when others then
        v_skipped := v_skipped || jsonb_build_object('reason', sqlerrm, 'item', v_item);
      end;
    end loop;
    v_report := v_report || jsonb_build_object('fitness_template', jsonb_build_object('written', v_written, 'skipped', v_skipped));
  end if;

  return v_report;
end;
$$;

revoke all on function public.deposit_document_analysis(uuid, jsonb) from public, anon;
grant execute on function public.deposit_document_analysis(uuid, jsonb) to authenticated, service_role;
