const allowedVisibilities = new Set(['public', 'private', 'institution']);

/** Validate service fields against the deployed V2 service_details contract. */
export function buildV2ServicePayload(input) {
  const title = String(input.title || '').trim();
  const description = String(input.description || '').trim();
  const category = String(input.category || '').trim().toLocaleLowerCase('en-US').replace(/\s+/g, '-');
  const priceFrom = input.priceFrom == null || input.priceFrom === '' ? null : Number(input.priceFrom);
  const visibility = input.visibility || 'public';
  if (title.length < 3 || title.length > 120) throw new Error('Service titles must be 3 to 120 characters.');
  if (description.length < 10 || description.length > 2000) throw new Error('Service descriptions must be 10 to 2000 characters.');
  if (!category) throw new Error('Choose a service category.');
  if (!allowedVisibilities.has(visibility)) throw new Error('Choose a supported service visibility.');
  if (priceFrom != null && (!Number.isFinite(priceFrom) || priceFrom < 0 || priceFrom > 99_999_999.99 || Math.round(priceFrom * 100) / 100 !== priceFrom)) {
    throw new Error('Enter a valid service price from 0 to 99,999,999.99 with up to two decimal places.');
  }
  const pricingType = input.pricingType || (priceFrom === 0 ? 'free' : priceFrom == null ? 'negotiable' : 'fixed');
  if (!['free', 'fixed', 'hourly', 'negotiable'].includes(pricingType)) throw new Error('Choose a supported service pricing type.');
  if (['fixed', 'hourly'].includes(pricingType) && priceFrom == null) throw new Error('Fixed and hourly services need a price.');
  if (pricingType === 'free' && priceFrom !== 0) throw new Error('A free service must have a price of 0.');

  const currency = String(input.currency || 'INR').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Currency must be a three-letter code.');
  const deliveryMode = input.deliveryMode || 'online';
  if (!['online', 'offline', 'hybrid'].includes(deliveryMode)) throw new Error('Choose a supported delivery mode.');
  const parseOptionalInt = (value, label, minimum) => {
    if (value == null || value === '') return null;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < minimum || parsed > 3650) throw new Error(`${label} must be a valid whole number.`);
    return parsed;
  };
  const deliveryDaysMin = parseOptionalInt(input.deliveryDaysMin, 'Minimum delivery days', 1);
  const deliveryDaysMax = parseOptionalInt(input.deliveryDaysMax, 'Maximum delivery days', 1);
  const revisionsIncluded = parseOptionalInt(input.revisionsIncluded, 'Revisions', 0);
  if (deliveryDaysMax != null && deliveryDaysMin == null) throw new Error('Enter a minimum delivery estimate when setting a maximum.');
  if (deliveryDaysMin != null && deliveryDaysMax != null && deliveryDaysMax < deliveryDaysMin) throw new Error('Maximum delivery days must be at least the minimum.');
  const skills = [...new Set((Array.isArray(input.skills) ? input.skills : []).map((skill) => String(skill).trim()).filter(Boolean))];
  if (skills.length > 40 || skills.some((skill) => skill.length > 80)) throw new Error('Use up to 40 skills, each 80 characters or fewer.');
  const deliverables = input.deliverables == null ? null : String(input.deliverables).trim() || null;
  const exclusions = input.exclusions == null ? null : String(input.exclusions).trim() || null;
  if ((deliverables?.length || 0) > 5000 || (exclusions?.length || 0) > 5000) throw new Error('Deliverables and exclusions must be 5000 characters or fewer.');

  return {
    title, description, category, priceFrom, visibility,
    details: {
      pricing_type: pricingType, price_amount: priceFrom, currency, delivery_mode: deliveryMode,
      is_available: input.isAvailable ?? true,
      delivery_days_min: deliveryDaysMin, delivery_days_max: deliveryDaysMax,
      revisions_included: revisionsIncluded, deliverables, exclusions, skills,
    },
  };
}
