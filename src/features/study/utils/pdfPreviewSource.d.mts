export type PdfPreviewSource = { kind: 'drive' | 'direct'; id: string | null; openUrl: string; downloadUrl: string };
export declare function resolvePdfPreviewSource(raw: string): PdfPreviewSource;
export declare function validatePdfDownload(status: number, contentType: string | undefined, size: number, maxBytes: number): void;
