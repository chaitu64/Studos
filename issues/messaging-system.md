# STUDOS messaging issues

This file records the approved messaging audit issues and the implementation status. It does not replace Android, web, or two-account verification.

| ID | Area | Issue | Change | Status |
| --- | --- | --- | --- | --- |
| M01 | Conversation | Android keyboard covered the composer. | Use keyboard avoidance on Android and iOS; keep the composer in the flexible screen layout. | Implemented; device check needed |
| M02 | Requests | Accepted requests stayed in the active request inbox. | Query only pending requests and remove a completed request from the active list after the RPC succeeds. | Implemented; two-account check needed |
| M03 | Direct messages | Sender names and avatars repeated in every bubble. | Use sender grouping; keep direct conversation identity in the header. | Implemented |
| M04 | Message layout | Bubbles used excessive space. | Reduce padding, group spacing, and limit width on wide screens. | Implemented |
| M05 | Conversation | Permanent collaboration banner and quick replies occupied thread space. | Remove them. | Implemented |
| M06 | Scrolling | Keyboard movement and new messages could disturb older-message reading. | Track proximity to the bottom and preserve scroll position while loading history. | Implemented; device check needed |
| M07 | Receipts | Timestamps and read labels were inconsistent. | Show compact timestamps at the end of message groups and only show supported read state. | Implemented; two-account check needed |
| M08 | Header | Options button immediately opened Block confirmation. | Use a compact options menu with supported actions; keep Block confirmation. | Implemented |
| M09 | Inbox | Conversation rows and request lists were bulky. | Use compact rows, unread badges, pending-only request sections, and short empty states. | Implemented |
| M10 | Recipient search | Search downloaded the full profile directory. | Use debounced, paged Supabase search with stale-response protection. | Implemented; live search check needed |
| M11 | History | Older-message control could remain after history ended. | Track page exhaustion and preserve position when loading older messages. | Implemented; long-history check needed |

## Verification still needed

- On an Android development build, open and close the keyboard, type multiline messages, and check the composer with both gesture and button navigation.
- With two authorized accounts, accept a pending request and confirm it leaves Requests, enters All and Direct, and retains the introduction and chat history.
- Check live Realtime updates, read cursors, reconnection, recipient search, and pagination against Supabase.
- The current `chat_inbox_activity()` RPC does not return the latest sender ID, so the inbox cannot reliably prefix outgoing previews with `You:` without another query or a reviewed RPC change. No database change was made.

No messaging database migration was applied for these UI changes.
