export type V2ServiceCreateInput = {
  title: string;
  description: string;
  category: string;
  priceFrom?: number | null;
  pricingType?: 'free' | 'fixed' | 'hourly' | 'negotiable';
  visibility?: 'public' | 'private' | 'institution';
  deliveryMode?: string;
  currency?: string;
  isAvailable?: boolean;
  deliveryDaysMin?: number | null;
  deliveryDaysMax?: number | null;
  revisionsIncluded?: number | null;
  deliverables?: string | null;
  exclusions?: string | null;
  skills?: string[];
};
export type V2ServiceCreatePayload = {
  title: string;
  description: string;
  category: string;
  priceFrom: number | null;
  visibility: 'public' | 'private' | 'institution';
  details: {
    pricing_type: 'free' | 'fixed' | 'hourly' | 'negotiable';
    price_amount: number | null;
    currency: string;
    delivery_mode: string;
    is_available: boolean;
    delivery_days_min: number | null;
    delivery_days_max: number | null;
    revisions_included: number | null;
    deliverables: string | null;
    exclusions: string | null;
    skills: string[];
  };
};
export declare function buildV2ServicePayload(input: V2ServiceCreateInput): V2ServiceCreatePayload;
