/** Development preview only. Never enable database writes from this flag. */
export const V2_TOOLKIT_DATABASE_WRITES_APPROVED = false;

export function assertV2ToolkitWritesBlocked(): never {
  throw new Error('Toolkit changes are read-only until database authorization and write approval are completed.');
}
