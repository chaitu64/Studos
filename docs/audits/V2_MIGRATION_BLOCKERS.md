# StudOS V2 Migration Blockers

Audit date: 2026-12-13. Planning only. No source or database changes authorized.

| ID | Priority | Affected feature | Evidence | Dependencies | Recommended action | Validation | DB change actually necessary? |
|---|---|---|---|---|---|---|---|
| V2B-001 | P0 | All V2 | report/database.generated.ts and deployed catalog absent; V2 repos import missing generated module | Catalog | Restore authoritative catalog/type evidence | Contract query + generated type parity | Unknown |
| V2B-002 | P0 | Production reads | v2FeatureFlags.ts:2-13 gates all flags with __DEV__; collaboration flag likewise | Cutover plan | Design canonical production V2 configuration after verification | Production build flag tests | Not known |
| V2B-003 | P0 | V2 mutations | v2WriteAuthority.ts and v2ToolkitFlags.ts hard false for Toolkit | DB grants/RLS | Keep gates until database/API proof | authenticated + anonymous negative tests | Unknown |
| V2B-004 | P0 | Type safety | TypeScript fails on missing generated types and TS7053 in collaboration panel/feed adapter | V2 generated contract | Restore valid types, then address typing in implementation phase | Full TypeScript check | No, inherently |
| V2B-005 | P1 | Content lifecycle | postService and legacy forms remain; V2 content repo exists | subtype contract, generated types | Connect forms and remove fallback only after parity | per-kind create/edit/remove and restart | Unknown |
| V2B-006 | P1 | Ideas | ideasService/bookmarks still reachable | canonical IDs, comments/collaboration | Source-aware UI migration | idea CRUD/interactions/access tests | Unknown |
| V2B-007 | P1 | Polls | poll/create conditional branch; pollService uses legacy RPC/tables | poll detail/options/vote contract | Verify and connect full V2 lifecycle | expiry/results/immutability | Unknown |
| V2B-008 | P1 | Problems/help | legacy services; V2 solution UI but contract incomplete | problem/help subtype and solution APIs | Map every operation to deployed V2 contract | owner/privacy/solution acceptance | Unknown |
| V2B-009 | P1 | Student services | legacy CRUD and saves; dedicated V2 repository not found | catalog type/details | Verify unified content support | create/discover/bookmark/contact | Unknown |
| V2B-010 | P1 | Academic resources | V2 reads; resourceApi legacy CRUD/bookmarks/reports | resource RPC and Storage rules | Verify full lifecycle and signed file access | upload/view/delete/denial tests | Unknown |
| V2B-011 | P1 | Teams | retained public teams/team_applications overlap V2 requests | canonical relationship and atomic capacity | Verify team identity and transaction semantics | duplicate and concurrent final slot | Unknown |
| V2B-012 | P1 | Profile/work | V2 portfolio reads; add-work remains; work schema unknown | privacy contract | Verify experience CRUD and private access | two-account CRUD/privacy | Unknown |
| V2B-013 | P1 | Saved content | Profile mixes legacy saves and V2 savedContent | canonical domain identifiers | Migrate save sources by feature | cross-screen/account isolation | Unknown |
| V2B-014 | P1 | Reporting | issueReportService writes app_issue_reports; Toolkit submit_report is separate | bug vs moderation targets | Preserve distinction and verify each contract | report persistence/access | Unknown |
| V2B-015 | P2 | Search | studentDirectoryService aggregates legacy services | V2 search/query coverage | Migrate by domain with bounded pages | filters/privacy/navigation | Unknown |
| V2B-016 | P2 | Notifications/blocking | Shared notification UI; V2 event contract unavailable | catalog/triggers/shared policy | Verify sources and blocked-user behavior | deduplication/private-target tests | Unknown |
| V2B-017 | P2 | Storage | shared upload/signing services; policies unavailable | buckets/path rules | Verify policy and authenticated Storage API | owner/reader/denial tests | Unknown |
| V2B-018 | P1 | Data identity | no migration mapping export available | old/new ID mapping | Read-only check duplicates/orphans/bookmarks/deep links | integrity queries | No until evidence says otherwise |
| V2B-019 | P1 | Runtime | no authenticated nonproduction session supplied | synthetic accounts | Execute approved two-account tests later | persistence/access/concurrency | No |

## Database changes genuinely required

None can be proven from current evidence. The absent catalog makes DATABASE_CAPABILITY_MISSING an unjustified classification. V2B-001 is a verification blocker, not a proven schema gap.

## Phase 3 dependency order

1. Recover and inspect deployed catalog plus generated V2 types.
2. Resolve type compilation blockers under a later implementation authorization.
3. Migrate reads for already-supported Home, Idea Hub, Study Hub and Profile paths with source-aware canonical IDs.
4. Connect content create/edit/remove forms and each subtype.
5. Migrate poll, problem/solution, help and service operations only after matching contracts.
6. Unify reactions/comments/bookmarks and collaboration/team workflows after grants/RLS are confirmed.
7. Complete academic file lifecycle and Toolkit/reporting.
8. Validate synthetic accounts, privacy, restart persistence and Storage.
9. Retire V1 paths only after every reachable operation has a verified replacement; preserve shared public infrastructure.

Phase 3 is not ready for broad migration. Catalog/type recovery and compile reconciliation are prerequisites. This report does not begin Phase 3.

## Catalog reconciliation update

The previously missing deployed catalog is now available at docs/audits/V2_LATEST_DATABASE_CATALOG.txt. It confirms the exported V2 schema snapshot (PostgreSQL 17.11; 42 base tables; 35 V2 routines; 34 authenticated EXECUTE; zero anon EXECUTE). V2B-001 is narrowed: deployed catalog evidence is now present, but generated V2 TypeScript types remain missing. V2B-003 is narrowed: RPC existence and authenticated grants are visible for the catalog-listed operations, but runtime authorization tests and API behavior remain unverified. No database capability gap is proven.

Phase 3 remains blocked on missing read-migration reports, generated types, successful compilation, and authenticated runtime verification. No Phase 3 migration began.

## Type artifact clarification

The type artifact at docs/audits/database.generated.ts is explicitly reconstructed rather than Supabase CLI generated, and its header warns that nullability and insert/update required fields are approximate. It is also not at the path imported by V2 repositories. V2B-001 therefore remains open for generated type parity and compilation; catalog recovery itself is complete.
