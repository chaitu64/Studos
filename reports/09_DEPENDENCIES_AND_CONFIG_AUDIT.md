# Dependency and configuration audit

## Cleanup execution update — 2026-12-14

No npm or Python package was removed: the backend command remains necessary for academic resource APIs, and no package was proven exclusive to Unstop. `package.json`, `package-lock.json`, and Python requirements were left as found in the user worktree. README setup text now describes the resource API and no longer documents Unstop or `EXPO_PUBLIC_API_URL` for opportunities. Existing package/lockfile modifications were not overwritten. Dependency synchronization and clean install were not rerun.

## Runtime/build configuration

- `package.json` has one Expo Router app entry: `expo-router/entry`; scripts are `start`, `start:backend`, `android`, `ios`, `web`, `lint`.
- `app.json` configures Expo Router, font, notifications, web bundler `metro`, icons and native modules.
- `tsconfig.json` uses strict mode, Expo base, `@/*` → `src/*`, includes `src/**/*.ts(x)`, excludes `supabase/functions` and `node_modules`.
- `eslint.config.js` uses `eslint-config-expo/flat`; lint is non-fixing.
- No `next.config.*`, Next.js package, Babel config, or Metro config was found at root in the inspected listing. Expo web support is configured and must be preserved.
- `app.json` references `assets/icon.png`, Android foreground/background/monochrome and `assets/favicon.png`; all exist.

## Manifest drift and findings

| ID | Finding | Evidence | Recommendation |
|---|---|---|---|
| AUD-0070 | `requirements.txt` mixes Python runtime requirements with JavaScript/Expo package/version entries | It includes `node`, `npm`, React/Expo/TypeScript and PyMuPDF. Current Node app manifest is `package.json`; Python backend likely needs a focused requirements file | MANUAL REVIEW; split/normalize only after checking deployment/runtime consumers |
| AUD-0071 | README references `.env.example`, but file is absent | Root listing; `.gitignore` includes explicit `!.env.example` | Restore template only in an approved implementation task, with safe public keys/placeholders; no secrets copied |
| AUD-0072 | README describes Unstop opportunities as current | README sections explicitly instruct starting backend | Documentation conflicts with stated product intent; update only after feature retirement is approved |
| AUD-0073 | `skills-lock.json` and `.mcp.json` are developer tooling config, not Expo runtime imports | Root config manifests; `.mcp.json` names Supabase server | KEEP/WORKFLOW REVIEW; do not delete based on application imports |
| AUD-0074 | Current `package.json` dependencies are not proven unused by import search alone | Expo plugins/native integration/dynamic imports require manifest-aware inspection | No dependency removals recommended. No `knip`, Madge, dependency-cruiser or jscpd installed/run |
| AUD-0075 | Lockfile is present and large; required for reproducible npm installs | `package-lock.json` is tracked, README recommends `npm ci` | KEEP |

No manifests were changed, no packages installed/uninstalled and no lockfile regenerated. No Next.js-only dependency/config was found in the inspected root/package manifest; README’s old opportunity integration is not Next.js code.
