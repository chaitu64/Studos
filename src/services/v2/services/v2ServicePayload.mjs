const allowedVisibilities = new Set(['public', 'private', 'institution']);

/** Map the service form contract to fields accepted by V2 create_content. */
export function buildV2ServicePayload(input) {
  const title = String(input.title || '').trim();
  const description = String(input.description || '').trim();
  const category = String(input.category || '').trim().toLocaleLowerCase('en-US').replace(/\s+/g, '-');
  const priceFrom = input.priceFrom;
  const visibility = input.visibility || 'public';
  if (title.length < 3 || title.length > 120) throw new Error('Service titles must be 3 to 120 characters.');
  if (description.length < 10 || description.length > 2000) throw new Error('Service descriptions must be 10 to 2000 characters.');
  if (!category) throw new Error('Choose a service category.');
  if (!allowedVisibilities.has(visibility)) throw new Error('Choose a supported service visibility.');
  if (!Number.isFinite(priceFrom) || priceFrom < 0 || priceFrom > 99_999_999.99 || Math.round(priceFrom * 100) / 100 !== priceFrom) {
    throw new Error('Enter a valid service price from ₹0 to ₹99,999,999.99 with up to two decimal places.');
  }
  if (input.pricingType && !['free', 'fixed', 'hourly'].includes(input.pricingType)) throw new Error('Choose a supported service pricing type.');
  if (priceFrom > 0 && input.pricingType === 'free') throw new Error('A free service must have a price of ₹0.');
  const pricingType = priceFrom === 0 ? 'free' : input.pricingType || 'fixed';
  return {
    title,
    description,
    category,
    priceFrom,
    visibility,
    details: {
      pricing_type: pricingType,
      price_amount: priceFrom,
      currency: 'INR',
      delivery_mode: input.deliveryMode || 'online',
      is_available: true,
    },
  };
}
