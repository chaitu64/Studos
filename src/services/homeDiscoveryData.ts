export interface StudentSpotlight {
  id: string; name: string; username?: string | null; avatar: string; branchYear: string; role: string; intro: string;
  college?: string; degree?: string; branch?: string; studyYear?: string;
  skills: string[]; currentWork: string; availability?: string; conversationId?: string;
  identity?: import('../types/index').StudentIdentity; isDemo?: boolean;
}

export interface StudentService {
  id: string; source?: 'legacy' | 'v2'; title: string; description: string; provider: StudentSpotlight; skills: string[]; availability: string; deliveryMode?: string; pricingType?: string; currency?: string; deliveryDaysMin?: number | null; deliveryDaysMax?: number | null; revisionsIncluded?: number | null; deliverables?: string | null; exclusions?: string | null; portfolioEvidence?: ServicePortfolioEvidence[]; category?: string; categoryId?: string; startingPrice?: number; createdAt?: string; isActive?: boolean; isSavedByViewer?: boolean; visibility?: 'public' | 'private' | 'institution';
}

interface ServicePortfolioEvidence {
  id: string;
  title: string;
  description: string;
  contentType: 'project' | 'achievement';
  authorId: string;
  links: string[];
}
