-- Roll back the additive profile-directory RPCs. The original profiles RLS
-- policy remains the sole source of profile-row visibility.
drop function if exists studos_v2.get_public_profile_directory_full(uuid[]);
drop function if exists studos_v2.get_public_profile_identity_directory_links(uuid[]);
drop function if exists studos_v2.get_public_profile_identity_directory(uuid[]);
drop function if exists studos_v2.get_chat_profile_directory(uuid[]);
