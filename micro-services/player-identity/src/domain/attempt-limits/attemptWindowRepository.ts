import type { Instant } from '../shared/time.ts'
import type { AttemptRule, AttemptWindow } from './attemptWindow.ts'

/** Where the attempts of each key are counted, such as the failed log-ins of one email. */
export type AttemptWindowRepository = Readonly<{
    /** Counts in one atomic step, by the rule of `countAttempt`: two attempts at the same moment are both counted. */
    countAttempt: (key: string, now: Instant, rule: AttemptRule) => Promise<AttemptWindow>
    findAttemptWindow: (key: string) => Promise<AttemptWindow | undefined>
    clearAttemptWindow: (key: string) => Promise<void>
}>
