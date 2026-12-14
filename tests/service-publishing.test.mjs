import assert from 'node:assert/strict';
import test from 'node:test';
import { buildV2ServicePayload } from '../src/services/v2/services/v2ServicePayload.mjs';
import { runSingleFlight } from '../src/services/v2/services/submissionGuard.mjs';
import { resolveV2ServiceCategoryById } from '../src/services/v2/services/v2ServiceCategory.mjs';
import { servicePublishingDiagnostic, servicePublishingErrorMessage } from '../src/services/v2/services/v2ServicePublishingErrors.mjs';

test('service category selection resolves by canonical V2 category ID', () => {
  const slugs = [
    'service-web-development', 'service-app-development', 'service-ui-ux-design',
    'service-graphic-design', 'service-video-editing', 'service-ai-machine-learning',
    'service-data-science', 'service-tutoring', 'service-content-writing',
    'service-digital-marketing', 'service-other',
  ];
  const categoryRows = slugs.map((slug, index) => ({
    id: `service-category-${index}`, name: slug, slug, parent_id: 'student-services-root',
  }));
  for (const category of categoryRows) assert.equal(resolveV2ServiceCategoryById(categoryRows, category.id), category);
  assert.equal(resolveV2ServiceCategoryById(categoryRows, 'development'), null, 'legacy slug-like text is not treated as a canonical ID');
});

test('service payload maps title, category, description, INR zero price and visibility to V2 fields', () => {
  const payload = buildV2ServicePayload({
    title: '  Website development  ',
    category: 'Development',
    description: ' I can develop a responsive website. ',
    priceFrom: 0,
    visibility: 'private',
  });

  assert.deepEqual(payload, {
    title: 'Website development',
    description: 'I can develop a responsive website.',
    category: 'development',
    priceFrom: 0,
    visibility: 'private',
    details: {
      pricing_type: 'free',
      price_amount: 0,
      currency: 'INR',
      delivery_mode: 'online',
      is_available: true,
      delivery_days_min: null,
      delivery_days_max: null,
      revisions_included: null,
      deliverables: null,
      exclusions: null,
      skills: [],
    },
  });
});

test('service payload maps a positive fixed price and rejects invalid prices', () => {
  const payload = buildV2ServicePayload({ title: 'Web', description: 'Website development service', category: 'Development', priceFrom: 10000, visibility: 'public' });
  assert.equal(payload.details.pricing_type, 'fixed');
  assert.equal(payload.details.price_amount, 10000);
  assert.equal(payload.details.currency, 'INR');

  for (const priceFrom of [-1, 1.234, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => buildV2ServicePayload({ title: 'Web', description: 'Website development service', category: 'Development', priceFrom }), /price/i);
  }
  assert.throws(() => buildV2ServicePayload({ title: 'Web', description: 'Website development service', category: 'Development', priceFrom: 10, pricingType: 'free' }), /free/i);
  assert.throws(() => buildV2ServicePayload({ title: 'Web', description: 'Website development service', category: '', priceFrom: 0 }), /category/i);
});

test('service payload supports negotiable pricing and expanded nullable details', () => {
  const payload = buildV2ServicePayload({
    title: 'Portfolio review', description: 'I can review student portfolio websites.', category: 'Design',
    pricingType: 'negotiable', priceFrom: null, currency: 'USD', deliveryMode: 'hybrid',
    deliveryDaysMin: 2, deliveryDaysMax: 5, revisionsIncluded: 1,
    deliverables: 'Written review', exclusions: 'Implementation work', skills: ['UX', '  UX ', 'Research'], isAvailable: false,
  });
  assert.deepEqual(payload.details, {
    pricing_type: 'negotiable', price_amount: null, currency: 'USD', delivery_mode: 'hybrid', is_available: false,
    delivery_days_min: 2, delivery_days_max: 5, revisions_included: 1,
    deliverables: 'Written review', exclusions: 'Implementation work', skills: ['UX', 'Research'],
  });
  assert.throws(() => buildV2ServicePayload({ title:'Service',description:'A valid service description',category:'Design',pricingType:'fixed',priceFrom:null }), /price/i);
  assert.throws(() => buildV2ServicePayload({ title:'Service',description:'A valid service description',category:'Design',priceFrom:10,deliveryDaysMin:5,deliveryDaysMax:2 }), /maximum/i);
  assert.throws(() => buildV2ServicePayload({ title:'Service',description:'A valid service description',category:'Design',priceFrom:10,revisionsIncluded:-1 }), /revisions/i);
});

test('service submission shares an in-flight promise and invokes the operation once', async () => {
  const lock = { current: null };
  let calls = 0;
  let resolveTask;
  const task = () => {
    calls += 1;
    return new Promise((resolve) => { resolveTask = resolve; });
  };

  const first = runSingleFlight(lock, task);
  const second = runSingleFlight(lock, task);
  assert.equal(calls, 0, 'task starts on the next microtask');
  await Promise.resolve();
  assert.equal(calls, 1);
  resolveTask('published');
  assert.deepEqual(await Promise.all([first, second]), ['published', 'published']);
  assert.equal(lock.current, null);
});

test('submission errors are propagated and a safe retry can run', async () => {
  const lock = { current: null };
  const actualError = new Error('V2 category lookup failed');
  await assert.rejects(runSingleFlight(lock, async () => { throw actualError; }), (error) => error === actualError);
  assert.equal(lock.current, null);

  let retried = false;
  assert.equal(await runSingleFlight(lock, async () => { retried = true; return 'confirmed'; }), 'confirmed');
  assert.equal(retried, true);
});

test('service publishing errors preserve Supabase diagnostics in development and show safe actionable messages', () => {
  const databaseError = { code: 'P0001', message: 'Unsupported detail field', details: 'private database detail', hint: 'internal hint' };
  assert.deepEqual(servicePublishingDiagnostic(databaseError), databaseError);
  assert.match(servicePublishingErrorMessage(databaseError), /server update/i);
  assert.equal(servicePublishingErrorMessage({ code: '42501', message: 'permission denied' }), 'Your account cannot publish this service.');
  assert.equal(servicePublishingErrorMessage({ code: 'P0001', message: 'Invalid pricing amount' }), 'Enter a valid price and currency.');
  assert.equal(servicePublishingErrorMessage({ code: 'PGRST301', message: 'JWT expired' }), 'Please sign in to publish your service.');
  assert.equal(servicePublishingErrorMessage({ code: 'XX000', message: 'internal database error' }), 'Service publishing failed. Please try again.');
});
