-- Enforce the profile bio limit on every INSERT/UPDATE path, including direct
-- authenticated PostgREST writes. Existing over-limit bios remain untouched and
-- can be retained during unrelated updates, but cannot be replaced by another
-- over-limit value.
create or replace function studos_v2.validate_profile_bio_length()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.bio is null or char_length(new.bio) <= 160 then
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'PROFILE_BIO_TOO_LONG: bio must be 160 characters or fewer'
      using errcode = '23514';
  end if;

  if new.bio is distinct from old.bio then
    raise exception 'PROFILE_BIO_TOO_LONG: bio must be 160 characters or fewer'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_profile_bio_length on studos_v2.profiles;
create trigger validate_profile_bio_length
before insert or update of bio on studos_v2.profiles
for each row execute function studos_v2.validate_profile_bio_length();
