/** Development preview only. Never enable database writes from this flag. */
export const V2_TOOLKIT_DATABASE_WRITES_APPROVED = false;

/** Narrow, development-only approval for the existing Submit Tool RPC. */
export const V2_TOOL_SUBMISSION_DATABASE_WRITES_APPROVED = __DEV__ && process.env.EXPO_PUBLIC_STUDOS_TEST_ALLOW_WRITES === 'true';

/** Kept off until authenticated owner and cross-account tests pass. */
export const V2_TOOL_EDIT_DATABASE_WRITES_APPROVED = false;
/** Kept off until authenticated offer ownership/readback tests pass. */
export const V2_TOOL_OFFER_DATABASE_WRITES_APPROVED = false;

export function assertV2ToolkitWritesBlocked(): never {
  throw new Error('Toolkit changes are read-only until database authorization and write approval are completed.');
}
