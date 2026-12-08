// Supabase Edge runtime. Only the scheduler supplies the worker secret.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

type Job = {
  message_id: string; device_id: string; lease: string; device_token: string;
  recipient_id: string; conversation_id: string; ticket: string | null;
};
type Result = { status: 'ok' | 'error'; id?: string; details?: { error?: string } };
const expo = async (path: string, payload: unknown) => {
  const token = Deno.env.get('EXPO_ACCESS_TOKEN');
  const response = await fetch('https://exp.host/--/api/v2/push/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Expo unavailable');
  return (await response.json()).data;
};

Deno.serve(async (request) => {
  const secret = Deno.env.get('CHAT_PUSH_WORKER_SECRET');
  if (request.method !== 'POST' || !secret || request.headers.get('Authorization') !== 'Bearer ' + secret)
    return new Response(null, { status: 403 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const { data, error } = await db.rpc('claim_chat_push');
    if (error) throw error;
    const jobs: Job[] = data;
    const finish = async (job: Job, result: Result | undefined) => {
      if (!result) return; // Missing receipt or transport failure: retry after lease expiration.
      let outcome: string;
      if (result.status === 'ok') outcome = job.ticket ? 'done' : 'ticket';
      else if (result.details?.error === 'DeviceNotRegistered') outcome = 'invalid';
      else throw new Error('Expo delivery error');
      const update = await db.rpc('finish_chat_push', {
        job_message: job.message_id, job_device: job.device_id, job_lease: job.lease,
        outcome, expo_ticket: result.id ?? null,
      });
      if (update.error) throw update.error;
    };
    const deliveries = jobs.filter((job) => !job.ticket);
    const receipts = jobs.filter((job) => job.ticket);
    const groups = await Promise.allSettled([
      (async () => {
        if (!deliveries.length) return;
        const tickets: Result[] = await expo('send', deliveries.map((job) => ({
          to: job.device_token, title: 'STUDOS', body: 'You have a new message.', channelId: 'messages',
          data: { type: 'chat', conversationId: job.conversation_id, recipientId: job.recipient_id },
          ttl: 1800, collapseId: job.conversation_id,
        })));
        await Promise.all(deliveries.map((job, i) => finish(job, tickets[i])));
      })(),
      (async () => {
        if (!receipts.length) return;
        const statuses = await expo('getReceipts', { ids: receipts.map((job) => job.ticket) });
        await Promise.all(receipts.map((job) => finish(job, statuses[job.ticket!])));
      })(),
    ]);
    if (groups.some((result) => result.status === 'rejected')) throw new Error('Delivery incomplete');
    return Response.json({ processed: jobs.length });
  } catch {
    return new Response('Chat push delivery will retry.', { status: 503 });
  }
});
