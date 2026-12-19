# StudOS backend

The API is a FastAPI application. `server.py` remains as a compatibility entry point for the existing `python backend/server.py` command and `npm run start:backend` script. Academic PDF routes retain their legacy paths and payloads.

## Local setup

Use Python 3.10 or newer. From the repository root, install dependencies and copy `backend/.env.example` to `backend/.env`, then set the Supabase project URL and publishable/anonymous key for readiness, authentication and analytics. Do not commit local secrets. `python backend/server.py` loads `backend/.env` automatically for local development; environment variables already set in the process take precedence. Hosted deployments should set secrets in the hosting service's environment settings.

```powershell
python -m pip install -r backend/requirements.txt
$env:ENVIRONMENT = 'development'
$env:HOST = '127.0.0.1'
$env:PORT = '5001'
python backend/server.py
```

Alternatively run `uvicorn backend.app.main:app --host 127.0.0.1 --port 5001`. Visit `/health` for compatible liveness, `/api/v1/health` for versioned health, and `/api/v1/ready` for a Supabase connectivity check. Readiness returns 503 when Supabase is not configured or unavailable. Authenticated identity is at `/api/v1/auth/me` and accepts the existing Supabase access token as `Authorization: Bearer <token>`.

The local academic-resource API remains at `/api/resources`. It supports the existing list, detail, upload, original PDF, thumbnail and rendered-page endpoints. It stores local development uploads under `backend/storage/resources` and is not a replacement for the app's Supabase academic-resource storage.

## Configuration and deployment

See `.env.example` for the supported settings. Production deployments must provide HTTPS Supabase URL, a publishable key, exact browser origins, allowed hostnames and (when file URLs need to be returned) an HTTPS `PUBLIC_API_BASE_URL`. Set `ENVIRONMENT=production`; API docs are disabled in that environment. Keep `SUPABASE_SERVICE_ROLE_KEY` only in the backend secret manager. Permanent GitHub cache mutations remain disabled unless `GITHUB_ANALYTICS_WRITES_ENABLED=true` in nonproduction. The owner-only `/github/analyze` operation uses the authenticated user's profile read, official public GitHub API, and bounded in-memory cache; it does not write the protected cache table. Optional `GITHUB_API_TOKEN` is used only for official public GitHub API calls and must remain backend-only.

Profile Experience create, edit, delete, and private attachment uploads are disabled by default in every environment. Enable them with `EXPERIENCE_PERSISTENCE_ENABLED=true` only after confirming the `studos_v2.profile_experiences` and `profile_experience_attachments` tables, the private `studos-media` bucket, and owner-scoped authorization. Production requires the backend-only `SUPABASE_SERVICE_ROLE_KEY`; the API additionally verifies each caller's Supabase access token and scopes every write to that caller.

Chat push delivery uses the existing `public.claim_chat_push`, `public.get_chat_push_payload`, and `public.finish_chat_push` RPCs. Run `python -m backend.chat_push_worker` as a separate long-lived server process with `SUPABASE_URL`, backend-only `SUPABASE_SERVICE_ROLE_KEY`, and optionally `EXPO_ACCESS_TOKEN` in its secret environment. Expo builds need `EXPO_PUBLIC_EAS_PROJECT_ID` (or `extra.eas.projectId`) to register device tokens through the authenticated `public.register_chat_device` RPC. The worker honors recipient settings, read state, session validity and blocks enforced by the RPCs; temporary failures are retried when the database lease expires. No production worker deployment target is configured in this repository.

The Dockerfile builds from the repository root (`docker build -f backend/Dockerfile .`). Persist or externally manage local PDF storage if that compatibility API is deployed. Configure health checks against `/health`, terminate TLS at the deployment edge, use a non-root runtime where supported by the platform, set resource limits, and provide secrets through the deployment secret facility rather than image build arguments. Keep a single backend process/replica until refresh coordination is moved to a shared lock. The backend has no production deployment manifest or hosting target in this repository yet.

## API security boundary

Supabase Auth's `/auth/v1/user` validates the access token signature and expiration over HTTPS. The backend then checks issuer, authenticated audience, expiry and subject agreement, deriving identity only from Supabase's verified user response. Normal PostgREST requests use the publishable key plus the user's bearer token so RLS applies. GitHub cache writes are table-specific gateway methods that verify the owner token and operate only on their own row. The V2 block check targets `studos_v2.user_blocks`, checks both directions through a fixed backend-only query, and returns only an authorization decision. Public analytics remain unavailable because the live profile schema/settings do not define a profile visibility or institution-access contract. A manually linked profile URL remains unverified; no OAuth ownership flow is configured.

## Expo connection

The frontend accepts `EXPO_PUBLIC_STUDOS_API_URL` as a public base URL and sends the current Supabase session token to `/api/v1`. With no override, Expo Web and iOS use `http://localhost:5001`; Android emulator uses `http://10.0.2.2:5001`. For a physical Android device, set the variable to the development computer's LAN address (for example `http://192.168.1.20:5001`), run the backend on `0.0.0.0`, and allow the port on the private network. Production builds must set it to the HTTPS API host. Expo Web origins also need to be listed exactly in backend `ALLOWED_ORIGINS`.

The frontend environment sample is `.env.example`. Never put a service-role key or GitHub API token in any `EXPO_PUBLIC_*` variable.

## GitHub API

- `GET /api/v1/github/analytics` reads the owner's cached analytics through RLS.
- `POST /api/v1/github/analyze` analyzes the authenticated owner's linked public account and returns temporary owner-scoped results without database writes.
- `POST /api/v1/github/analytics/refresh` is the separate permanent cache refresh path and remains disabled when writes are off.
- `PUT /api/v1/github/analytics/publication` publishes or hides the owner's cache.
- `DELETE /api/v1/github/analytics` removes the owner's GitHub URL association and cached analytics.
- `GET /api/v1/profiles/{profile_user_id}/github/analytics` reads published analytics after profile and block checks.

Permanent refresh, publication and disconnect return 503 while writes are disabled. The temporary cache is process-local, bounded, expires after the configured TTL (24 hours by default), and is not shared across replicas or preserved after restart. See `../GITHUB_ANALYTICS_IMPLEMENTATION_REPORT.md` for metrics and limits.

Run the tests from the repository root with:

```powershell
python -m unittest discover -s backend -t . -p "test_*.py" -v
```
