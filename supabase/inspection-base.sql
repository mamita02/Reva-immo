-- =====================================================================
-- REVA — Photographie de la base Supabase (lecture seule, ne modifie rien)
-- À coller dans Supabase > SQL Editor > Run.
-- Résultat : une seule cellule JSON à copier en entier (bouton "Copy" sur la cellule).
-- =====================================================================
select jsonb_pretty(jsonb_build_object(

  -- 1. Tables et colonnes du schéma public (type, défaut, obligatoire)
  'tables', (
    select jsonb_object_agg(t.table_name, t.cols) from (
      select c.table_name,
             jsonb_agg(jsonb_build_object(
               'col', c.column_name,
               'type', c.data_type || coalesce('(' || c.udt_name || ')', ''),
               'null', c.is_nullable,
               'def', c.column_default
             ) order by c.ordinal_position) as cols
      from information_schema.columns c
      where c.table_schema = 'public'
      group by c.table_name
    ) t
  ),

  -- 2. Nombre de lignes et dernière activité par table
  'lignes', (
    select jsonb_object_agg(relname, jsonb_build_object(
      'lignes', n_live_tup, 'ajouts', n_tup_ins, 'modifs', n_tup_upd, 'suppr', n_tup_del))
    from pg_stat_user_tables where schemaname = 'public'
  ),

  -- 3. Contraintes (clés, check, uniques, liens entre tables)
  'contraintes', (
    select jsonb_agg(jsonb_build_object('table', conrelid::regclass::text, 'nom', conname, 'def', pg_get_constraintdef(oid)))
    from pg_constraint where connamespace = 'public'::regnamespace
  ),

  -- 4. Triggers (ex. notification e-mail sur les demandes)
  'triggers', (
    select jsonb_agg(jsonb_build_object('table', tgrelid::regclass::text, 'nom', tgname, 'def', pg_get_triggerdef(oid)))
    from pg_trigger where not tgisinternal and tgrelid::regclass::text not like 'storage.%' and tgrelid::regclass::text not like 'auth.%'
  ),

  -- 5. Fonctions SQL du schéma public (code complet)
  'fonctions', (
    select jsonb_agg(jsonb_build_object('nom', p.proname, 'args', pg_get_function_identity_arguments(p.oid), 'code', pg_get_functiondef(p.oid)))
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  ),

  -- 6. Règles de sécurité (RLS) des tables et du stockage
  'policies', (
    select jsonb_agg(jsonb_build_object('table', schemaname || '.' || tablename, 'nom', policyname, 'cmd', cmd, 'roles', roles, 'using', qual, 'check', with_check))
    from pg_policies where schemaname in ('public', 'storage')
  ),

  -- 7. Index
  'index', (
    select jsonb_agg(jsonb_build_object('table', tablename, 'def', indexdef))
    from pg_indexes where schemaname = 'public'
  ),

  -- 8. Vues
  'vues', (
    select jsonb_agg(jsonb_build_object('nom', table_name, 'def', view_definition))
    from information_schema.views where table_schema = 'public'
  ),

  -- 9. Extensions activées (pg_net pour les e-mails, etc.)
  'extensions', (select jsonb_agg(extname || ' ' || extversion) from pg_extension),

  -- 10. Buckets de stockage
  'buckets', (select jsonb_agg(jsonb_build_object('id', id, 'public', public, 'limite', file_size_limit, 'types', allowed_mime_types)) from storage.buckets),

  -- 11. Clés de textes du site (pour la traduction) et dernières modifications
  'site_texts', (select jsonb_build_object('nb', count(*), 'derniere_modif', max(updated_at)) from public.site_texts),
  'biens', (select jsonb_build_object('nb', count(*), 'publies', count(*) filter (where publie), 'derniere_modif', max(updated_at)) from public.biens),
  'demandes', (select jsonb_build_object('nb', count(*), 'derniere', max(created_at)) from public.demandes)

)) as photographie_base;

-- ---------------------------------------------------------------------
-- Facultatif : tâches planifiées. À lancer seule, uniquement si
-- "pg_cron" apparaît dans la liste "extensions" du résultat ci-dessus.
-- select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------
