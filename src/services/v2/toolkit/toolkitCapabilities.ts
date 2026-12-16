/** Toolkit-specific write gates; these do not alter write access in other V2 modules. */
export const TOOLKIT_CAPABILITIES = {
  helpfulVotes: true,
  bookmarks: true,
  reviews: true,
  reports: true,
  submissions: true,
  submissionEdits: true,
} as const;

export type ToolkitCapability = keyof typeof TOOLKIT_CAPABILITIES;

export function assertToolkitCapability(capability: ToolkitCapability) {
  if (!TOOLKIT_CAPABILITIES[capability]) throw new Error('This Toolkit action is not enabled.');
}
