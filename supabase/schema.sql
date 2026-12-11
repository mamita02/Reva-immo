-- =====================================================================
--  REVA Immobilier — base de données de l'espace admin (Supabase)
--  À exécuter UNE fois : Supabase → SQL Editor → New query → coller → Run.
--  Peut être relancé sans risque (tout est idempotent).
-- =====================================================================

-- ---------- 1. Administrateurs autorisés ----------
-- Seuls les e-mails listés ici peuvent modifier le site (même si quelqu'un se crée un compte).
create table if not exists public.admin_users (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admin_users where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- 2. Biens ----------
create table if not exists public.biens (
  ref         text primary key,                         -- référence affichée (ex. 25619)
  categories  text[] not null default '{}'              -- ventes / vefa / terrains (un bien peut être dans plusieurs)
              check (categories <@ array['ventes','vefa','terrains']::text[]),
  titre       text not null check (length(trim(titre)) > 0),
  quartier    text,
  adresse     text,
  type        text,                                     -- Appartement, Villa, Terrain…
  prix        bigint check (prix is null or prix >= 0), -- F CFA
  lot         boolean not null default false,           -- prix "dès" (plusieurs lots)
  prix_m2     bigint check (prix_m2 is null or prix_m2 >= 0), -- prix au m² "dès" (programmes)
  surface     numeric check (surface is null or surface >= 0),
  chambres    integer check (chambres is null or chambres >= 0),
  sdb         integer check (sdb is null or sdb >= 0),
  statut      text not null default 'Disponible' check (statut in ('Disponible','En attente','Vendu')),
  etape       text,                                     -- VEFA : Sur plan / En construction / En finition / Non précisé
  imgs        text[] not null default '{}',             -- photos, la 1re est la photo principale
  equip       text[] not null default '{}',             -- équipements
  extrait     text,                                     -- description
  titre_en    text,                                     -- titre en anglais (site /en/, facultatif)
  extrait_en  text,                                     -- description en anglais (facultatif)
  lien        text,
  ordre       integer not null default 0,               -- ordre d'affichage (plus petit = en premier)
  publie      boolean not null default true,            -- visible sur le site
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists biens_ordre_idx on public.biens (ordre, ref);

-- ---------- 3. Textes du site ----------
create table if not exists public.site_texts (
  key        text primary key,                          -- valeur de l'attribut data-edit dans le HTML
  value      text not null,
  updated_at timestamptz not null default now()
);

-- ---------- 4. Date de mise à jour automatique ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists biens_touch on public.biens;
create trigger biens_touch before update on public.biens for each row execute function public.touch_updated_at();
drop trigger if exists site_texts_touch on public.site_texts;
create trigger site_texts_touch before update on public.site_texts for each row execute function public.touch_updated_at();

-- ---------- 5. Règles de sécurité (RLS) ----------
alter table public.admin_users enable row level security;
alter table public.biens       enable row level security;
alter table public.site_texts  enable row level security;

drop policy if exists "admin_users: lire sa propre ligne" on public.admin_users;
create policy "admin_users: lire sa propre ligne" on public.admin_users
  for select to authenticated using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "biens: lecture publique" on public.biens;
create policy "biens: lecture publique" on public.biens
  for select to anon, authenticated using (publie or public.is_admin());
drop policy if exists "biens: ajout admin" on public.biens;
create policy "biens: ajout admin" on public.biens
  for insert to authenticated with check (public.is_admin());
drop policy if exists "biens: modification admin" on public.biens;
create policy "biens: modification admin" on public.biens
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "biens: suppression admin" on public.biens;
create policy "biens: suppression admin" on public.biens
  for delete to authenticated using (public.is_admin());

drop policy if exists "textes: lecture publique" on public.site_texts;
create policy "textes: lecture publique" on public.site_texts
  for select to anon, authenticated using (true);
drop policy if exists "textes: ajout admin" on public.site_texts;
create policy "textes: ajout admin" on public.site_texts
  for insert to authenticated with check (public.is_admin());
drop policy if exists "textes: modification admin" on public.site_texts;
create policy "textes: modification admin" on public.site_texts
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "textes: suppression admin" on public.site_texts;
create policy "textes: suppression admin" on public.site_texts
  for delete to authenticated using (public.is_admin());

grant select on public.biens, public.site_texts to anon;
grant select, insert, update, delete on public.biens, public.site_texts to authenticated;
grant select on public.admin_users to authenticated;

-- ---------- 6. Stockage des photos (bucket public "biens") ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('biens', 'biens', true, 10485760, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "photos biens: ajout admin" on storage.objects;
create policy "photos biens: ajout admin" on storage.objects
  for insert to authenticated with check (bucket_id = 'biens' and public.is_admin());
drop policy if exists "photos biens: modification admin" on storage.objects;
create policy "photos biens: modification admin" on storage.objects
  for update to authenticated using (bucket_id = 'biens' and public.is_admin());
drop policy if exists "photos biens: suppression admin" on storage.objects;
create policy "photos biens: suppression admin" on storage.objects
  for delete to authenticated using (bucket_id = 'biens' and public.is_admin());
drop policy if exists "photos biens: lecture admin" on storage.objects;
create policy "photos biens: lecture admin" on storage.objects
  for select to authenticated using (bucket_id = 'biens' and public.is_admin());

-- ---------- 7. Demandes d'information sur les biens (bouton « Poser une question ») ----------
-- Tout visiteur peut ENVOYER une demande ; seuls les administrateurs peuvent les LIRE.
create table if not exists public.demandes (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  bien_ref     text check (length(bien_ref) <= 20),
  bien_titre   text check (length(bien_titre) <= 200),
  bien_url     text check (length(bien_url) <= 500),
  nom          text not null check (length(trim(nom)) between 2 and 120),
  telephone    text check (length(telephone) <= 40),
  email        text check (length(email) <= 160),
  contact_pref text check (contact_pref in ('Appel','WhatsApp','E-mail')),
  sujets       text[] not null default '{}' check (cardinality(sujets) <= 12),
  message      text check (length(message) <= 3000),
  traite       boolean not null default false,
  check (coalesce(telephone, '') <> '' or coalesce(email, '') <> '')
);
create index if not exists demandes_date_idx on public.demandes (created_at desc);
alter table public.demandes enable row level security;

drop policy if exists "demandes: envoi public" on public.demandes;
create policy "demandes: envoi public" on public.demandes
  for insert to anon, authenticated with check (traite = false);
drop policy if exists "demandes: lecture admin" on public.demandes;
create policy "demandes: lecture admin" on public.demandes
  for select to authenticated using (public.is_admin());
drop policy if exists "demandes: suivi admin" on public.demandes;
create policy "demandes: suivi admin" on public.demandes
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "demandes: suppression admin" on public.demandes;
create policy "demandes: suppression admin" on public.demandes
  for delete to authenticated using (public.is_admin());

grant insert on public.demandes to anon, authenticated;
grant select, update, delete on public.demandes to authenticated;
notify pgrst, 'reload schema';
