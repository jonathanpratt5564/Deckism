-- Profile banner support. New users receive all free active avatars and banners,
-- then equip the default avatar and banner.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS banner_id uuid REFERENCES public.cosmetics(id);

CREATE OR REPLACE FUNCTION public.check_avatar_owned()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.avatar_id is distinct from old.avatar_id and new.avatar_id is not null then
    if not exists (
      select 1 from user_cosmetics
      where user_id = new.id and cosmetic_id = new.avatar_id
    ) then
      raise exception 'You do not own this cosmetic';
    end if;
  end if;
  return new;
end $function$

CREATE OR REPLACE FUNCTION public.give_new_profile_cosmetics()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  default_avatar_id uuid;
  default_banner_id uuid;
begin
  insert into user_cosmetics (user_id, cosmetic_id)
  select new.id, id
  from cosmetics
  where type in ('avatar', 'banner')
    and is_active
    and is_free
  on conflict do nothing;

  select id into default_avatar_id
  from cosmetics
  where type = 'avatar'
    and is_default
    and is_active
  limit 1;

  select id into default_banner_id
  from cosmetics
  where type = 'banner'
    and is_default
    and is_active
  limit 1;

  update profiles
  set avatar_id = default_avatar_id,
      banner_id = default_banner_id
  where id = new.id;

  return new;
end $function$

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  supplied_username text;
  base_username text;
  new_username text;
  id_suffix text;
begin
  supplied_username := nullif(
    btrim(new.raw_user_meta_data ->> 'username'),
    ''
  );

  if supplied_username is not null then
    new_username := supplied_username;
  else
    base_username := lower(
      regexp_replace(
        coalesce(
          nullif(new.raw_user_meta_data ->> 'preferred_username', ''),
          nullif(new.raw_user_meta_data ->> 'full_name', ''),
          nullif(new.raw_user_meta_data ->> 'name', ''),
          nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
          'player'
        ),
        '[^a-zA-Z0-9_]',
        '',
        'g'
      )
    );

    if length(base_username) < 3 then
      base_username := 'player';
    end if;

    id_suffix := left(replace(new.id::text, '-', ''), 8);
    new_username := left(base_username, 6) || '_' || id_suffix;
  end if;

  insert into public.profiles (id, username)
  values (new.id, new_username);

  return new;
end;
$function$

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$

| trigger                            | table                 | definition                                                                                                                                                                                                                                   |
| ---------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| on_auth_user_created               | auth.users            | CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user()                                                                                                                               |
| profiles_give_cosmetics            | profiles              | CREATE TRIGGER profiles_give_cosmetics AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION give_new_profile_cosmetics()                                                                                                            |
| profiles_check_avatar              | profiles              | CREATE TRIGGER profiles_check_avatar BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION check_avatar_owned()                                                                                                                     |
| tr_check_filters                   | realtime.subscription | CREATE TRIGGER tr_check_filters BEFORE INSERT OR UPDATE ON realtime.subscription FOR EACH ROW EXECUTE FUNCTION realtime.subscription_check_filters()                                                                                         |
| protect_bucket_control_update_role | storage.buckets       | CREATE TRIGGER protect_bucket_control_update_role AFTER UPDATE OF lifecycle_configuration, lifecycle_configuration_generation ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.enforce_bucket_lifecycle_service_role('service_role') |
| protect_bucket_control_insert      | storage.buckets       | CREATE TRIGGER protect_bucket_control_insert BEFORE INSERT ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.protect_bucket_control_columns('service_role')                                                                           |
| protect_bucket_control_update      | storage.buckets       | CREATE TRIGGER protect_bucket_control_update BEFORE UPDATE OF lifecycle_configuration, lifecycle_configuration_generation ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.protect_bucket_control_columns()                          |
| protect_buckets_delete             | storage.buckets       | CREATE TRIGGER protect_buckets_delete BEFORE DELETE ON storage.buckets FOR EACH STATEMENT EXECUTE FUNCTION storage.protect_delete()                                                                                                          |
| enforce_bucket_name_length_trigger | storage.buckets       | CREATE TRIGGER enforce_bucket_name_length_trigger BEFORE INSERT OR UPDATE OF name ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.enforce_bucket_name_length()                                                                      |
| protect_objects_delete             | storage.objects       | CREATE TRIGGER protect_objects_delete BEFORE DELETE ON storage.objects FOR EACH STATEMENT EXECUTE FUNCTION storage.protect_delete()                                                                                                          |
| update_objects_updated_at          | storage.objects       | CREATE TRIGGER update_objects_updated_at BEFORE UPDATE ON storage.objects FOR EACH ROW EXECUTE FUNCTION storage.update_updated_at_column()                                                                                                   |
