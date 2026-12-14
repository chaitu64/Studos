import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function readEnv(path) {
  try {
    const values = {};
    for (const line of readFileSync(new URL(path, import.meta.url), 'utf8').split(/\r?\n/)) {
      const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
      if (match) values[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
    }
    return values;
  } catch { return {}; }
}

const staging = readEnv('../.env.test.local');
const application = readEnv('../.env');
const required = ['STUDOS_TEST_SUPABASE_URL', 'STUDOS_TEST_SUPABASE_ANON_KEY',
  'STUDOS_TEST_USER_A_EMAIL', 'STUDOS_TEST_USER_A_PASSWORD', 'STUDOS_TEST_USER_B_EMAIL', 'STUDOS_TEST_USER_B_PASSWORD'];
const ready = staging.STUDOS_TEST_ENVIRONMENT === 'disposable-staging'
  && staging.STUDOS_TEST_ALLOW_WRITES === 'true'
  && required.every((key) => Boolean(staging[key]))
  && staging.STUDOS_TEST_USER_A_EMAIL !== staging.STUDOS_TEST_USER_B_EMAIL
  && (staging.STUDOS_TEST_SUPABASE_URL?.replace(/\/$/, '') !== application.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '')
    || staging.STUDOS_TEST_ALLOW_APP_PROJECT === 'true');

test('V2 teammate role persists and rejects another account', { skip: ready ? false : 'A separate disposable staging project and two synthetic accounts are required.' }, async () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const owner = createClient(staging.STUDOS_TEST_SUPABASE_URL, staging.STUDOS_TEST_SUPABASE_ANON_KEY, options);
  const other = createClient(staging.STUDOS_TEST_SUPABASE_URL, staging.STUDOS_TEST_SUPABASE_ANON_KEY, options);
  const anonymous = createClient(staging.STUDOS_TEST_SUPABASE_URL, staging.STUDOS_TEST_SUPABASE_ANON_KEY, options);
  const a = await owner.auth.signInWithPassword({ email: staging.STUDOS_TEST_USER_A_EMAIL, password: staging.STUDOS_TEST_USER_A_PASSWORD });
  const b = await other.auth.signInWithPassword({ email: staging.STUDOS_TEST_USER_B_EMAIL, password: staging.STUDOS_TEST_USER_B_PASSWORD });
  assert.ifError(a.error);
  assert.ifError(b.error);
  assert.notEqual(a.data.user.id, b.data.user.id);

  const ids = [];
  const token = randomUUID().slice(0, 8);
  async function makeOpening(visibility) {
    const title = `Synthetic teammate role ${token}`;
    const eventName = `Synthetic project ${token}`;
    const created = await owner.schema('studos_v2').rpc('create_content', {
      p_kind: 'team_opening', p_title: title, p_description: 'Synthetic test opening for UI design and accessibility.',
      p_visibility: visibility, p_details: { event_name: eventName, role_title: title, positions_available: 2 },
    });
    assert.ifError(created.error);
    assert.match(created.data, /^[0-9a-f-]{36}$/i);
    ids.push(created.data);
    const metadata = await owner.schema('studos_v2').rpc('set_content_metadata', {
      p_id: created.data, p_tags: [], p_skills: [`Synthetic skill ${token}`], p_relationship: 'required',
    });
    assert.ifError(metadata.error);
    const published = await owner.schema('studos_v2').rpc('publish_content', { p_id: created.data });
    assert.ifError(published.error);
    assert.equal(published.data, created.data);
    return { id: created.data, title, eventName };
  }

  try {
    const publicOpening = await makeOpening('public');
    const content = await owner.schema('studos_v2').from('contents').select('id,title,description,visibility,status,published_at,author_id').eq('id', publicOpening.id).single();
    assert.ifError(content.error);
    assert.equal(content.data.author_id, a.data.user.id);
    assert.equal(content.data.visibility, 'public');
    assert.equal(content.data.status, 'published');
    assert.ok(content.data.published_at);
    const detail = await owner.schema('studos_v2').from('team_opening_details').select('event_name,event_organizer,event_format,event_location,event_starts_at,event_ends_at,preparation_starts_at,preparation_ends_at,project_summary,project_stage,responsibilities,required_skills,preferred_skills,hours_per_week_min,hours_per_week_max,meeting_schedule,attendance_requirements,eligibility_requirements,team_expectations,credit_and_ownership_terms,expense_terms,application_instructions,role_title,positions_available,opening_status').eq('content_id', publicOpening.id).single();
    assert.ifError(detail.error);
    assert.equal(detail.data.event_name, publicOpening.eventName);
    assert.equal(detail.data.role_title, publicOpening.title);
    assert.equal(detail.data.positions_available, 2);
    assert.equal(detail.data.opening_status, 'open');
    assert.deepEqual(detail.data.required_skills, []);
    assert.deepEqual(detail.data.preferred_skills, []);
    const contentSkills = await owner.schema('studos_v2').from('content_skills').select('skill_id,relationship_type').eq('content_id', publicOpening.id);
    assert.ifError(contentSkills.error);
    assert.ok(contentSkills.data.some((row) => row.relationship_type === 'required'));
    const skills = await owner.schema('studos_v2').from('skills').select('name').in('id', contentSkills.data.map((row) => row.skill_id));
    assert.ifError(skills.error);
    assert.ok(skills.data.some((row) => row.name === `Synthetic skill ${token}`));
    const confirmationColumns = await owner.schema('studos_v2').from('collaboration_requests')
      .select('availability_confirmed,terms_acknowledged,applicant_evidence_url').eq('content_id', publicOpening.id).limit(1);
    assert.ifError(confirmationColumns.error);

    const publicForOther = await other.schema('studos_v2').from('contents').select('id').eq('id', publicOpening.id).maybeSingle();
    assert.ifError(publicForOther.error);
    assert.equal(publicForOther.data?.id, publicOpening.id);
    const unauthorizedEdit = await other.schema('studos_v2').rpc('edit_content', { p_id: publicOpening.id, p_title: 'Unauthorized', p_description: 'Unauthorized' });
    assert.equal(unauthorizedEdit.error?.code, 'P0001');
    assert.match(unauthorizedEdit.error.message, /Content unavailable/i);
    const unauthorizedRemove = await other.schema('studos_v2').rpc('remove_content', { p_id: publicOpening.id });
    assert.equal(unauthorizedRemove.error?.code, 'P0001');
    assert.match(unauthorizedRemove.error.message, /Content unavailable/i);

    const edited = await owner.schema('studos_v2').rpc('edit_content', { p_id: publicOpening.id, p_title: `${publicOpening.title} edited`, p_description: 'Edited synthetic opening.' });
    assert.ifError(edited.error);
    const editedRead = await owner.schema('studos_v2').from('contents').select('title,description').eq('id', publicOpening.id).single();
    assert.ifError(editedRead.error);
    assert.equal(editedRead.data.title, `${publicOpening.title} edited`);
    assert.equal(editedRead.data.description, 'Edited synthetic opening.');

    const privateOpening = await makeOpening('private');
    const ownPrivate = await owner.schema('studos_v2').from('contents').select('id').eq('id', privateOpening.id).maybeSingle();
    assert.ifError(ownPrivate.error);
    assert.equal(ownPrivate.data?.id, privateOpening.id);
    const otherPrivate = await other.schema('studos_v2').from('contents').select('id').eq('id', privateOpening.id).maybeSingle();
    assert.ifError(otherPrivate.error);
    assert.equal(otherPrivate.data, null);

    const anonAttempt = await anonymous.schema('studos_v2').rpc('create_content', {
      p_kind: 'team_opening', p_title: 'Anonymous attempt', p_description: 'Must be rejected.',
      p_visibility: 'public', p_details: { event_name: 'Attempt', role_title: 'Attempt', positions_available: 1 },
    });
    assert.equal(anonAttempt.error?.code, '42501');
  } finally {
    for (const id of ids) {
      const removed = await owner.schema('studos_v2').rpc('remove_content', { p_id: id });
      assert.ifError(removed.error);
      assert.equal(removed.data, id);
    }
    await owner.auth.signOut();
    await other.auth.signOut();
  }
});
