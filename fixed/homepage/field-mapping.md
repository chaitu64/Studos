# Homepage field mapping: repository contract

These mappings are confirmed from frontend service payloads and reads, **not** from the deployed PostgreSQL schema. Live nullability, defaults, foreign keys, RLS and grants still require read-only database verification.

| Content | Form field | Repository persistence target | Type in client | Create | Edit | Feed/detail | Status |
|---|---|---|---|---|---|---|---|
| Post/Build/Poll feed post | Title | `posts.title` | string | Yes | Yes | Both | Source mapped |
| Post/Build/Poll feed post | Description | `posts.content` | string | Yes | Yes | Both | Source mapped |
| Post/Build/Poll feed post | Type | `posts.post_type` | enum-like string | Yes | No | Both | System selected; stored values unchanged |
| Post/Build/Poll feed post | Tags | `posts.tags` | string[] | Yes | Yes | Both | Source mapped |
| Post/Build/Poll feed post | Links | `posts.links` | string[] | Yes | Yes | Both | Source mapped |
| Build | GitHub/demo URLs | `posts.metadata.githubUrl/demoUrl` | string/null | Yes | Yes | Both | Source mapped; live JSON contract unverified |
| Build | Technologies/roles | `posts.metadata.technologies/rolesNeeded` | string[] | Yes | Yes | Both | Source mapped; live JSON contract unverified |
| Post/Build | Images | `posts.image_urls` after Storage upload | string[] | Yes | No | Both | Editing deferred |
| Idea | Title, description and extended fields | `ideas` via `ideasService` | strings/arrays | Yes | Dedicated route | Both | Source mapped; live schema unverified |
| Problem | Title, description, context, expected solution, category, tags, attachments | `problems` via `studentCommunityService` | strings/arrays | Yes | Dedicated route | Both | Source mapped; live schema unverified |
| Help Needed | Title, description, category, skills, help type, attachments | `help_requests` via `studentCommunityService` | strings/arrays | Yes | Dedicated route | Both | Source mapped; live schema unverified |
| Service | Title, description, category, starting price | `services.title/description/category/price_from` | string/number/null | Yes | Connect editor | Both | Source mapped |
| Service | Skills, availability, extra links | Appended to `services.description` text by Home | string/array | Yes | Not structured | Description only | Unsupported as structured fields in inspected service contract |
| Poll | Question, description, options, external URL, closing time | `create_community_poll` RPC; separate `posts` insert | strings/array/date | Yes | No option edits | Both | Transaction boundary requires review |
| All authored content | Owner | Auth UUID in table ownership column | UUID | Service managed | Immutable | Author profile join | Must match `profiles.auth_user_id`, never `profiles.id` |
| All content | ID/timestamps/status/counts | Database or service managed | UUID/date/number | System | System | Both | Not editable inputs |
