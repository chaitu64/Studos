-- Keep the profile identity contract explicit: first, middle, and last names
-- are persisted independently so the UI does not have to overload one field.
alter table studos_v2.profiles
  add column if not exists first_name text,
  add column if not exists middle_name text,
  add column if not exists last_name text,
  add column if not exists username text;

comment on column studos_v2.profiles.first_name is 'Profile first/given name.';
comment on column studos_v2.profiles.middle_name is 'Optional profile middle name.';
comment on column studos_v2.profiles.last_name is 'Profile last/family name.';
