export interface StudentSpotlight {
  id: string; name: string; avatar: string; branchYear: string; role: string; intro: string;
  college?: string; degree?: string; branch?: string; studyYear?: string;
  skills: string[]; currentWork: string; availability?: string; conversationId?: string;
  identity?: import('../types/index').StudentIdentity; isDemo?: boolean;
}

export interface StudentService {
  id: string; source?: 'legacy' | 'v2'; title: string; description: string; provider: StudentSpotlight; skills: string[]; availability: string; deliveryMode?: string; pricingType?: string; category?: string; categoryId?: string; startingPrice?: number; createdAt?: string; isActive?: boolean; isSavedByViewer?: boolean; visibility?: 'public' | 'private' | 'institution';
}
