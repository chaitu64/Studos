# STUDOS messaging design and functionality audit

This report records the read-only audit of the existing Expo, React Native and Supabase messaging implementation. No messaging screenshots were available in the conversation or repository. Visual findings below come from component structure and style values. The keyboard overlap is a user-reported device observation. No device or two-account integration test was performed for this audit.

## Issues

| Issue ID | Screen | Current issue | Root cause | Recommended improvement | Priority | Affected files |
|---|---|---|---|---|---|---|
| M01 | Conversation | The composer sits beneath the Android keyboard, as reported by the user. | Source-confirmed: `KeyboardAvoidingView` has no Android behavior and `app.json` has no explicit keyboard layout setting. The composer follows the message list inside that view. The exact device resize behavior remains unverified. | Test Android window resizing and safe-area insets on a device, then keep the composer directly above the keyboard and let the message list use the remaining height. Test keyboard open, close and multiline growth. | P0 | `src/app/chat/[id].tsx`, `app.json` |
| M02 | Requests | Accepted requests remain listed under Received or Sent. | Source-confirmed: the acceptance RPC changes the request to `accepted`, but the inbox renders every returned request regardless of status. | Show only pending requests in the active Requests list. Keep accepted history accessible only if there is a clear need for it. The accepted conversation should appear in All and Direct. | P1 | `src/app/(tabs)/chat.tsx`, `src/services/chatService.ts` |
| M03 | Conversation | Each incoming message repeats the avatar and sender name. | Source-confirmed: both render for every incoming message, including consecutive messages from the same person. | Group consecutive messages by sender and time. In direct chats, identify the participant in the header and show an avatar only where it helps distinguish a group sender. | P2 | `src/app/chat/[id].tsx` |
| M04 | Conversation | Bubbles and surrounding space consume substantial screen height. | Source-confirmed: each bubble has 10 px vertical padding, each row has 12 px bottom spacing, and the thread has a banner and permanent quick replies. | Tighten spacing within message groups while retaining a larger gap between groups and dates. Measure the result on small screens before choosing final values. | P2 | `src/app/chat/[id].tsx` |
| M05 | Conversation | The collaboration banner and quick replies occupy permanent thread space. | Source-confirmed: both render above every conversation's composer. A quick-reply tap sends immediately. | Remove the banner. Display quick replies conditionally, or make a tap place text in the composer for review before sending. | P1 | `src/app/chat/[id].tsx` |
| M06 | Conversation | The newest message may stay obscured when the keyboard opens. | Source-confirmed: automatic scrolling runs when content size changes and the user was already near the bottom. There is no keyboard-open scroll adjustment. | Preserve the reader's position when viewing history. When they are at the bottom and focus the composer, scroll the latest message into view after the available height changes. | P1 | `src/app/chat/[id].tsx` |
| M07 | Conversation | Message time and read state are difficult to scan. | Source-confirmed: timestamps use 9 px text inside each bubble. “Read” is appended to individual outgoing timestamps. There is no confirmed delivered state. | Use a legible compact timestamp and show read state on the latest applicable outgoing message. Keep delivered indicators absent until delivery tracking exists. | P2 | `src/app/chat/[id].tsx` |
| M08 | Conversation | The three-dot icon does not open a menu. | Source-confirmed: tapping it immediately starts the block confirmation. The header subtitle can also repeat long academic information. | Open a small options menu with a clearly labelled Block action. Keep the name prominent and truncate secondary details. | P1 | `src/app/chat/[id].tsx` |
| M09 | Inbox | Request and conversation states are easy to confuse. | Source-confirmed: All, Unread, Direct, Groups and Requests share one filter row, while Requests opens another Received/Sent row. Accepted records add to that clutter. | Keep the first row compact and indicate the pending request count. Give Received and Sent clear selected states and a dedicated empty state for each. | P2 | `src/app/(tabs)/chat.tsx` |
| M10 | New message | Finding a recipient may become slow as STUDOS grows. | Source-confirmed: the service loads profiles in 500-row pages until it has the entire directory, then searches locally. | Search eligible profiles remotely with pagination while retaining the current compact selector. | P1 | `src/services/chatService.ts`, `src/app/(tabs)/chat.tsx` |
| M11 | Conversation | Older-history loading depends on the number currently displayed. | Source-confirmed: “Load older messages” appears whenever the accumulated array has at least 50 messages, even if the server has no older page. | Track whether the last page contained older records, and hide the control when history is exhausted. | P2 | `src/app/chat/[id].tsx` |

Priority definitions are P0 for critical functionality, P1 for major usability, P2 for visual and design improvements, and P3 for optional enhancements.

The keyboard diagnosis identifies a strong code-level cause, not a device-confirmed fix. Android window behavior, keyboard type and development-build configuration need device measurements before selecting the final adjustment. The accepted-request issue is confirmed in the frontend. The request RPC updates its status and associates the accepted conversation in `backend/migrations/011_secure_direct_chat_requests.sql`.

## Existing functionality and verification limits

Messages are saved through an idempotent RPC using a client message ID. The conversation screen shows an optimistic message, restores the draft on failure, loads older messages and subscribes to new messages. It refetches after a Realtime subscription and reconnects. Inbox activity supplies latest-message previews and unread counts. Read receipts use member read cursors. These paths are present in source, but this audit did not verify their behavior with two live accounts.

## Elements to keep, remove and improve

| Element | Recommendation |
|---|---|
| STUDOS colors, avatars, date separators, search, request decisions and retry states | Keep |
| “A space for student collaboration” banner | Remove |
| Permanent quick replies | Display conditionally |
| Names and avatars on every direct-message bubble | Improve through grouping |
| Timestamps, read indicators, header subtitle and three-dot action | Improve |
| Borders and spacing | Improve where they reduce room for messages |

## Proposed layouts

**Inbox.** Keep the STUDOS header and compact New message action. Place search above one horizontally scrollable filter row. Use a single conversation row with avatar, name, one-line preview, time and an unread badge only when needed. Show pending requests in Requests, with Received and Sent directly beneath its heading.

**Conversation.** Keep a compact back, avatar, name and options header. Give the message list the flexible space between header and composer. Group consecutive bubbles, use date separators sparingly and keep timestamps readable. Place one expandable multiline composer and a 44 px or larger send target immediately above the keyboard.

## Recommended implementation order and risks

Address M01 and M06 first on a physical Android device, including a small screen, multiline text, keyboard dismissal and return from background. Then correct M02 and verify acceptance across two accounts. Refine the thread and inbox layouts after those behaviors work. Check web and tablet sizing, touch targets, font scaling and dark-theme contrast during that pass.

M01 could affect safe-area spacing and scrolling across Android keyboard modes. M02 must retain accepted request records and existing conversation IDs while changing what the Requests screen displays. No recommendation in this report requires a database change.
