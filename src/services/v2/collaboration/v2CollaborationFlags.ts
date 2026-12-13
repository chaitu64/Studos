/** Collaboration read preview is opt-in by build environment. */
export const V2_COLLABORATION = process.env.EXPO_PUBLIC_V2_COLLABORATION === 'true';

export { V2_COLLABORATION_DATABASE_WRITES_APPROVED } from '../core/v2WriteAuthority';
