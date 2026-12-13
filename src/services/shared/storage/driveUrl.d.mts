export type NormalizedDriveUrl = { id: string; url: string; kind: 'file' | 'folder' };
export declare function normalizeDriveUrl(input: string): NormalizedDriveUrl;
