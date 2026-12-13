# StudOS V2 Feature Readiness Matrix

Audit date: 2026-12-13. Static source review only; no deployed database or authenticated runtime verification.

| Feature | V2 reads | V2 writes | Database verified | UI connected | Production ready | Status |
|---|---|---|---|---|---|---|
| Home feed | Yes, flag-gated | Content repository exists, gated | No | Partial; legacy context/callers remain | No | UI_INTEGRATION_REQUIRED |
| Stories | Feed mapping | Generic content lifecycle | No subtype contract | Partial | No | UNVERIFIED |
| Achievements | Feed/profile reads | Generic content lifecycle | No subtype contract | Partial | No | UNVERIFIED |
| Projects | Feed/profile reads | Generic content lifecycle | No subtype contract | Partial | No | UI_INTEGRATION_REQUIRED |
| Ideas/Idea Hub | Paginated V2 repo | Generic write/collaboration repos | No | Partial; ideasService remains | No | UI_INTEGRATION_REQUIRED |
| Swipe/student discovery | V2 opening discovery | Collaboration calls gated | No | Partial; other discovery sources retained | No | WRITE_GATE_BLOCKED |
| Polls | V2 options/results methods | Vote and generic content creation | No | Poll form conditional; legacy service remains | No | WRITE_GATE_BLOCKED |
| Problems | V2 feed/solution component | Full solution contract not established | No | Legacy community/interaction callers remain | No | UI_INTEGRATION_REQUIRED |
| Help requests | Kind mapped in source | Complete lifecycle unverified | No | Legacy service remains | No | UNVERIFIED |
| Student services | No dedicated V2 repo established | No dedicated V2 repo established | No | Legacy service remains | No | UNVERIFIED |
| Reactions | V2 engagement/state reads | set_reaction gated | No | Mixed V2 and legacy handlers | No | WRITE_GATE_BLOCKED |
| Comments/replies/reactions | V2 reads | V2 RPC calls gated | No | Partial V2 component; legacy route remains | No | WRITE_GATE_BLOCKED |
| Bookmarks/saved content | V2 repository | set_bookmark gated | No | Profile mixes V1/V2 saved items | No | WRITE_GATE_BLOCKED |
| Collaboration requests | V2 request/status reads | Three RPCs gated | No | V2 panel plus legacy applications | No | WRITE_GATE_BLOCKED |
| Team management | V2 read repository | Management contracts unverified | No | Existing public teams and V2 summary | No | UNVERIFIED |
| Academic resources | V2 repository reads | Full V2 lifecycle not established | No | Flag-based Study Hub; resourceApi legacy paths remain | No | UI_INTEGRATION_REQUIRED |
| PDF file workflow | V2 metadata + shared Storage helpers | Upload/download contract unknown | No | Reader route exists | No | UNVERIFIED |
| Profile/portfolio | V2 content/relationship reads | Profile/experience writes unverified | No | V2 reads plus legacy branches | No | UI_INTEGRATION_REQUIRED |
| Work experience | No verified V2 repository | No verified CRUD | No | add-work route exists | No | UNVERIFIED |
| Toolkit | V2 directory reads | Hard-disabled | No | Routes/hooks behind flag | No | WRITE_GATE_BLOCKED |
| Toolkit reviews/bookmarks/reports | V2 call sites | Hard-disabled | No | Partial | No | WRITE_GATE_BLOCKED |
| Search/directory | Some V2 profile/content | N/A | No | Legacy aggregate calls remain | No | UI_INTEGRATION_REQUIRED |
| Notifications | V2 events unverified | V2 events unverified | No | Shared UI exists | No | UNVERIFIED |
| Reporting/moderation | V2 Toolkit submit_report call | Toolkit hard-disabled; issue-report path legacy | No | Report modal uses legacy issue reporting | No | UNVERIFIED |
| Blocking | V2 path not established | Unknown | No | Shared chat blocking may exist | No | UNVERIFIED |
| Direct messaging/chat rooms | Retained shared infrastructure | Retained shared operations | Not checked live | Existing UI | No cutover proof | KEEP_SHARED |
| Opportunities/Explore | Retained provider/backend | Retained saves | Not checked live | Existing UI | Not a V2 content target | KEEP_SHARED |
| Auth/profiles/institutions | Retained shared infrastructure | Existing shared workflows | Not checked live | Existing UI | No cutover proof | KEEP_SHARED |

No feature is READY_VERIFIED because deployed contract and runtime evidence are unavailable.

## Catalog reconciliation update — 2026-12-13

The current readiness evidence now includes docs/audits/V2_LATEST_DATABASE_CATALOG.txt: 42 V2 base tables, 35 V2 functions, 34 effective authenticated EXECUTE permissions, zero anonymous permissions. Listed user-facing content/interaction/collaboration/problem-solution/Toolkit RPC signatures exist in that exported snapshot. Therefore database-verified at the *catalog signature/grant* level is true for those operations; it is not equivalent to runtime, policy-path, data persistence, or production readiness.

The matrix status does not change to production-ready: the generated V2 types and Phase 3 read reports are absent, TypeScript fails, write gates remain, and authenticated mutation tests were not run.

## Type artifact clarification

The catalog-derived docs/audits/database.generated.ts reconstruction is not CLI-generated and does not encode authoritative nullability/required fields. V2 source imports report/database.generated.ts, which is absent. The database catalog now verifies function signatures/grants at snapshot time, but generated-type parity and compilation remain blocked.
