-- Notify content owners about activity performed by other users.
-- The triggers are server-side so feed, Idea Hub, and detail-screen actions
-- all produce the same notification regardless of which client writes them.

create or replace function studos_v2.notify_content_activity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, studos_v2, public
as $$
declare
  owner_id uuid;
  actor_id uuid := auth.uid();
  event_name text;
  event_title text;
  event_body text;
  target text;
  comment_content_id uuid;
begin
  if actor_id is null then return new; end if;

  if tg_table_name = 'reactions' then
    select c.author_id into owner_id from studos_v2.contents c where c.id = new.content_id;
    event_name := 'content_reaction';
    event_title := 'New reaction';
    event_body := 'Someone reacted to your content.';
    target := '/v2-content/' || new.content_id::text;
  elsif tg_table_name = 'comments' then
    select c.author_id into owner_id from studos_v2.contents c where c.id = new.content_id;
    event_name := 'content_comment';
    event_title := 'New comment';
    event_body := 'Someone commented on your content.';
    target := '/v2-content/' || new.content_id::text;
  elsif tg_table_name = 'comment_reactions' then
    select c.author_id, c.content_id into owner_id, comment_content_id
    from studos_v2.comments c where c.id = new.comment_id;
    event_name := 'comment_reaction';
    event_title := 'Comment reaction';
    event_body := 'Someone reacted to your comment.';
    target := '/v2-content/' || comment_content_id::text;
  elsif tg_table_name = 'collaboration_requests' then
    if new.status <> 'pending' then return new; end if;
    select c.author_id into owner_id from studos_v2.contents c where c.id = new.content_id;
    event_name := 'collaboration_request';
    event_title := 'New collaboration request';
    event_body := 'Someone requested to collaborate on your content.';
    target := '/v2-content/' || new.content_id::text;
  else
    return new;
  end if;

  if owner_id is null or owner_id = actor_id then return new; end if;

  insert into studos_v2.notifications (recipient_id, event_type, title, body, target_path)
  values (owner_id, event_name, event_title, event_body, target);
  return new;
end;
$$;

drop trigger if exists notify_content_reaction on studos_v2.reactions;
create trigger notify_content_reaction
after insert on studos_v2.reactions
for each row execute function studos_v2.notify_content_activity();

drop trigger if exists notify_content_comment on studos_v2.comments;
create trigger notify_content_comment
after insert on studos_v2.comments
for each row execute function studos_v2.notify_content_activity();

drop trigger if exists notify_comment_reaction on studos_v2.comment_reactions;
create trigger notify_comment_reaction
after insert on studos_v2.comment_reactions
for each row execute function studos_v2.notify_content_activity();

drop trigger if exists notify_collaboration_request on studos_v2.collaboration_requests;
create trigger notify_collaboration_request
after insert on studos_v2.collaboration_requests
for each row execute function studos_v2.notify_content_activity();

revoke all on function studos_v2.notify_content_activity() from public;
grant execute on function studos_v2.notify_content_activity() to authenticated;
