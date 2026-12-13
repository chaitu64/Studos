export type SubmissionLock<T> = { current: Promise<T> | null };
export declare function runSingleFlight<T>(lock: SubmissionLock<T>, task: () => Promise<T>): Promise<T>;
