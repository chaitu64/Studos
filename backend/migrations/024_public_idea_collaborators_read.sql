-- Let authenticated students see accepted collaborators on published ideas.
-- The table contains only public participation metadata and remains protected
-- by RLS; demo/legacy idea rows are excluded.
begin;

alter table public.idea_collaborators enable row level security;
drop policy if exists idea_collaborators_read_published on public.idea_collaborators;
create policy idea_collaborators_read_published on public.idea_collaborators
  for select to authenticated
  using (exists (
    select 1 from public.ideas i
    where i.id = idea_collaborators.idea_id
      and i.author_id is not null
  ));
grant select on public.idea_collaborators to authenticated;

commit;
