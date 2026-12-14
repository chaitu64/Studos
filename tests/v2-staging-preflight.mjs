import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';

const values = {};
try {
  for (const line of readFileSync(new URL('../.env.test.local', import.meta.url), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (match) values[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
  }
} catch {
  // Staging credentials are intentionally local-only; the test below skips.
}
const required = ['STUDOS_TEST_SUPABASE_URL', 'STUDOS_TEST_SUPABASE_ANON_KEY', 'STUDOS_TEST_USER_A_EMAIL', 'STUDOS_TEST_USER_A_PASSWORD', 'STUDOS_TEST_USER_B_EMAIL', 'STUDOS_TEST_USER_B_PASSWORD'];
const ready = values.STUDOS_TEST_ENVIRONMENT === 'disposable-staging' && required.every((key) => Boolean(values[key]));

test('V2 staging preflight', { skip: ready ? false : 'Disposable staging credentials are required.' }, async () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const a = createClient(values.STUDOS_TEST_SUPABASE_URL, values.STUDOS_TEST_SUPABASE_ANON_KEY, options);
  const b = createClient(values.STUDOS_TEST_SUPABASE_URL, values.STUDOS_TEST_SUPABASE_ANON_KEY, options);
  try {
    const [first, second] = await Promise.all([
      a.auth.signInWithPassword({ email: values.STUDOS_TEST_USER_A_EMAIL, password: values.STUDOS_TEST_USER_A_PASSWORD }),
      b.auth.signInWithPassword({ email: values.STUDOS_TEST_USER_B_EMAIL, password: values.STUDOS_TEST_USER_B_PASSWORD }),
    ]);
    if (first.error || second.error || !first.data.user || !second.data.user) throw new Error('One or both synthetic staging accounts could not sign in.');
    if (first.data.user.id === second.data.user.id) throw new Error('The two test accounts resolve to the same user.');
    const [contents, teams] = await Promise.all([
      a.schema('studos_v2').from('contents').select('id', { count: 'exact', head: true }),
      a.from('teams').select('id', { count: 'exact', head: true }),
    ]);
    if (contents.error) throw new Error(`V2 content read failed: ${contents.error.code || 'unknown'}.`);
    if (teams.error) throw new Error(`Team read failed: ${teams.error.code || 'unknown'}.`);
    console.log(`STAGING_AUTH_OK accounts=2 visible_content_count=${contents.count} visible_team_count=${teams.count}`);
  } finally {
    await Promise.allSettled([a.auth.signOut(), b.auth.signOut()]);
  }
});
