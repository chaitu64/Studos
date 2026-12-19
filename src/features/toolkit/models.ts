export type ToolkitSort = 'helpful' | 'name';
export type ToolkitTab = 'tools' | 'discounts';

export type AiTool = {
  id: string;
  slug: string;
  name: string;
  description: string;
  use_cases: string | null;
  website_url: string;
  pricing_model: string | null;
  pricing_details: string | null;
  helpful_count: number;
  helped_by_me: boolean;
  bookmarked: boolean;
  review_count: number;
};

export type ToolReview = {
  id: string;
  tool_id: string;
  rating: number;
  review_text: string;
  use_case: string | null;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_avatar_url: string | null;
  is_mine: boolean;
};

export type OwnToolReview = {
  id: string;
  tool_id: string;
  author_id: string;
  rating: number;
  review_text: string;
  use_case: string | null;
  status: string;
  created_at: string;
  updated_at: string;
};

export type ToolReviewSummary = {
  tool_id: string;
  review_count: number;
  average_rating: number | null;
  rating_breakdown: Record<string, number>;
};

export type AiToolInput = {
  name: string;
  websiteUrl: string;
  description: string;
  useCases?: string;
  pricing?: string;
  pricingDetails?: string;
};

export type AiToolSubmission = {
  id: string;
  slug: string;
  name: string;
  description: string;
  website_url: string;
  use_cases: string | null;
  pricing_model: string | null;
  pricing_details: string | null;
  verification_status: 'pending' | 'verified' | 'rejected' | string;
};

export type StudentDiscount = {
  id: string;
  toolId: string;
  toolName: string;
  providerWebsiteUrl: string;
  providerLogoUrl: string | null;
  title: string;
  description: string | null;
  eligibility: string | null;
  redemptionUrl: string | null;
  expiresAt: string | null;
};

export type DirectoryPage = { items: AiTool[]; total: number; hasMore: boolean };
export type ToolDetailData = { tool: AiTool; summary: ToolReviewSummary; bookmarked: boolean };
export type ReviewPage = { items: ToolReview[]; hasMore: boolean };
