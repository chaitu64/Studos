/** Development preview only. Never enable database writes from this flag. */
export const V2_TOOLKIT_DATABASE_WRITES_APPROVED = true;

/** Submission RPC changed; keep closed until authenticated persistence/security tests pass. */
export const V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED = true;

/** Kept off until authenticated owner and cross-account tests pass. */
export const V2_TOOL_EDIT_DATABASE_WRITES_APPROVED = true;
/** Kept off until authenticated offer ownership/readback tests pass. */
export const V2_TOOL_OFFER_DATABASE_WRITES_APPROVED = true;

export function assertV2ToolkitWritesBlocked(): never {
  throw new Error('Toolkit changes are read-only until database authorization and write approval are completed.');
}
