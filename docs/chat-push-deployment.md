# STUDOS messaging deployment

## Database

Use SQL Editor in project `vkdviiwejdthsrgaxtsg`. Run [the read-only audit](../backend/diagnostics/chat_security_audit.sql) and check the migration history first. Migration 011 introduced the restrictive membership and sender policies, atomic acceptance RPC and unique direct-member pair. The existing Auth schema uses `conversation_members.user_id` and `messages.sender_id` for account UUIDs. Check that public profile lookup uses `profiles.auth_user_id`.

Apply each pending script as one transaction, in order.

1. [028 inbox and receipts](../backend/migrations/028_chat_inbox.sql) adds member read cursors and publishes chat changes. It checks for the existing restrictive guards before proceeding.
2. [029 reliable sends and in-app notifications](../backend/migrations/029_chat_reliability_and_push.sql) adds idempotent sends and notification links. Inspect existing message triggers first. The supported legacy notification trigger is replaced with the trigger for the current notification columns.
3. [030 Android push delivery](../backend/migrations/030_chat_push_delivery.sql) adds private session-bound device registrations and pending delivery jobs. Configure the worker before enabling registration on devices.

Deploy the app after its RPCs are available. Set `EXPO_PUBLIC_CHAT_REQUESTS_ENABLED=true` in the build environment when the request RPCs are ready. No SMTP settings are involved.

## Android credentials and development build

1. In the linked EAS project, confirm the project's UUID and the Android application ID used by the existing STUDOS build. Configure those existing values in Expo config as `extra.eas.projectId` and `android.package`.
2. Register that same application ID in Firebase Cloud Messaging. Download its **Android client** configuration and point `android.googleServicesFile` to it in the build environment. Use EAS Credentials → Android → Push Notifications (FCM V1) to upload the FCM service account key for the matching Google project. Keep the service account JSON in EAS credentials.
3. Build the development client with the updated Expo notifications plugin using the existing Android build profile. Install it on a physical Android device, sign in and grant notification permission. The app creates the Messages notification channel before requesting the Expo push token. Each device registration is tied to the current Supabase session. See [Expo SDK 58 notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) and [FCM V1 credentials](https://docs.expo.dev/push-notifications/fcm-credentials/).

## Trusted delivery worker

1. Generate a random worker secret of at least 32 bytes using a password manager. Save the same value as an Edge Function secret named `CHAT_PUSH_WORKER_SECRET` and as a Supabase Vault secret named `chat_push_worker_secret`. If Expo push security is enabled, set `EXPO_ACCESS_TOKEN` in Edge Function secrets. The hosted function uses the built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
2. Deploy the function from the repository root. Its endpoint verifies the scheduler's secret. It accepts no caller-supplied message, recipient or device IDs.

   ```sh
   supabase functions deploy chat-push --project-ref vkdviiwejdthsrgaxtsg --no-verify-jwt
   ```

3. Enable Supabase Cron and the `pg_net` extension. Schedule this SQL job once. The database reads the secret from Vault for each invocation.

   ```sql
   select cron.schedule('studos-chat-push', '* * * * *', $job$
     select net.http_post(
       url := 'https://vkdviiwejdthsrgaxtsg.supabase.co/functions/v1/chat-push',
       headers := jsonb_build_object(
         'Content-Type','application/json',
         'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='chat_push_worker_secret')
       ),
       body := '{}'::jsonb,
       timeout_milliseconds := 30000
     );
   $job$);
   ```

4. Send a message between two authorized accounts with the recipient's physical device in the background. Check the worker invocation status, tap the notification, confirm that the recipient opens the correct thread and check that the sender sees the read receipt. The worker polls Expo receipts starting 15 minutes after ticket acceptance. `DeviceNotRegistered` removes the stale device registration. Transient failures retry after the lease expires. Delivery is at least once if Expo accepts a push just before the worker loses its connection.

Foreground message delivery uses Supabase Realtime. Push delivery uses the scheduler interval plus Expo and Android delivery time. Push configuration and notification permission are optional for foreground chat.
