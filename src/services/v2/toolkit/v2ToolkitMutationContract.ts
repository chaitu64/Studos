import type { PostgrestError } from '@supabase/supabase-js';
import { v2ReadRepository } from '../core/v2ReadRepository';

/**
 * Temporary local typing for the four recently deployed Toolkit RPCs.
 * report/database.generated.ts predates these routines; regenerate official
 * types from the linked Supabase project before treating this as authoritative.
 */
type ToolkitMutationArgs = {
  submit_tool_with_details: {
    p_name: string;
    p_slug: string;
    p_url: string;
    p_description: string;
    p_pricing: string | null;
    p_logo_url: string | null;
    p_category_id: string;
  };
  update_submitted_tool: {
    p_tool_id: string;
    p_name: string;
    p_url: string;
    p_description: string;
    p_pricing: string | null;
    p_logo_url: string | null;
    p_category_id: string;
  };
  submit_tool_offer: {
    p_tool_id: string;
    p_title: string;
    p_description: string | null;
    p_eligibility: string | null;
    p_redemption_url: string | null;
    p_expires_at: string | null;
  };
  update_submitted_tool_offer: {
    p_offer_id: string;
    p_title: string;
    p_description: string | null;
    p_eligibility: string | null;
    p_redemption_url: string | null;
    p_expires_at: string | null;
  };
};

type ToolkitMutationClient = {
  rpc<K extends keyof ToolkitMutationArgs>(name: K, args: ToolkitMutationArgs[K]): Promise<{
    data: string | null;
    error: PostgrestError | null;
  }>;
};

export function toolkitMutationRpc() {
  return v2ReadRepository.schema() as unknown as ToolkitMutationClient;
}

/** Live DB adds submitted_by to tool_offers; generated types in this checkout predate it. */
export type OwnerScopedOfferRow = {
  id: string;
  tool_id: string;
  title: string;
  description: string | null;
  eligibility: string | null;
  redemption_url: string | null;
  expires_at: string | null;
  last_verified_at: string | null;
  verification_status: string;
  submitted_by: string;
};

type OwnerOfferResult = { data: OwnerScopedOfferRow[] | null; error: PostgrestError | null };
type OwnerOfferQuery = PromiseLike<OwnerOfferResult> & {
  eq(column: 'id', value: string): OwnerOfferQuery;
  eq(column: 'tool_id', value: string): OwnerOfferQuery;
  order(column: 'id', options: { ascending: boolean }): OwnerOfferQuery;
  limit(count: number): PromiseLike<OwnerOfferResult>;
};
type OwnerOfferSelect = { eq(column: 'submitted_by', value: string): OwnerOfferQuery };
type OwnerOfferClient = { from(table: 'tool_offers'): { select(columns: string): OwnerOfferSelect } };

export function ownerScopedOfferRead() {
  return v2ReadRepository.schema() as unknown as OwnerOfferClient;
}
