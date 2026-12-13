// V2 service_details.price_amount uses numeric(10,2).
const PRICE_ERROR = 'Enter a starting price from ₹0 to ₹99,999,999.99 with up to two decimal places.';

export function requireServicePrice(value: number | null | undefined): number {
  if (value == null) throw new Error('Enter a starting price, or 0 if the service is free.');
  if (!Number.isFinite(value) || value < 0 || value > 99_999_999.99 || Math.round(value * 100) / 100 !== value) {
    throw new Error(PRICE_ERROR);
  }
  return value;
}

export function parseServicePrice(input: string): number {
  const value = input.trim();
  if (!value) return requireServicePrice(null);
  if (value.toLowerCase() === 'free') return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) throw new Error(PRICE_ERROR);
  return requireServicePrice(Number(value));
}
