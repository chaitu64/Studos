export type V2ServiceCreateInput = {
  title: string;
  description: string;
  category: string;
  priceFrom: number;
  pricingType?: 'free' | 'fixed' | 'hourly';
  visibility?: 'public' | 'private' | 'institution';
  deliveryMode?: string;
};
export type V2ServiceCreatePayload = {
  title: string;
  description: string;
  category: string;
  priceFrom: number;
  visibility: 'public' | 'private' | 'institution';
  details: {
    pricing_type: 'free' | 'fixed' | 'hourly';
    price_amount: number;
    currency: 'INR';
    delivery_mode: string;
    is_available: true;
  };
};
export declare function buildV2ServicePayload(input: V2ServiceCreateInput): V2ServiceCreatePayload;
