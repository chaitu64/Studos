import assert from 'node:assert/strict';
import test from 'node:test';
import { buildV2ServicePayload } from '../src/services/v2/services/v2ServicePayload.mjs';
import { runSingleFlight } from '../src/services/v2/services/submissionGuard.mjs';
import { resolveV2ServiceCategoryById } from '../src/services/v2/services/v2ServiceCategory.mjs';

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
