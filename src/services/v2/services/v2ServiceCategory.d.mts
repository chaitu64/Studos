export type ServiceCategoryIdentity = { id: string; name: string; slug: string; parent_id: string | null };
export declare function resolveV2ServiceCategoryById(categories: ServiceCategoryIdentity[], id: string | undefined): ServiceCategoryIdentity | null;
