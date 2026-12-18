import { type Failure, failures } from '../shared/errors/failures.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { addDuration, type Duration, durationOfMinutes, type Instant, MILLISECONDS_IN_A_SECOND } from '../shared/time.ts'

/** How many attempts a key may make in how long. */
export type AttemptRule = Readonly<{ limit: number; windowLength: Duration }>
/** The attempts counted for one key since the first one, and when the count ends. Plain data: it goes to the database as it is. */
export type AttemptWindow = Readonly<{ attempts: number; endsAt: Instant }>
/** The failure of the contract, with the moment from which the same key may try again. */
export type TooManyAttempts = Failure<'tooManyAttempts'> & Readonly<{ retryAllowedAt: Instant }>
/** 10, not the 5 of the player's fake: with 5, anyone could lock another player out too easily (NIST allows up to 100). */
export const LOG_IN_BY_EMAIL: AttemptRule = { limit: 10, windowLength: durationOfMinutes(15) }
/** OWASP asks to limit the reset requests of one account: 5 an hour leave room for typing mistakes, not for a flood of mails. */
export const REQUEST_RESET_CODE_BY_EMAIL: AttemptRule = { limit: 5, windowLength: durationOfMinutes(60) }

/** The one boundary of a window, shared by counting and checking: at `endsAt` it is already over. */
function isWindowOver(window: AttemptWindow, now: Instant): boolean {
    return now >= window.endsAt
}

/** The first attempt, or the first after a window ended, opens a new window; the others never move its end. */
export function countAttempt(window: AttemptWindow | undefined, now: Instant, rule: AttemptRule): AttemptWindow {
    if (window === undefined || isWindowOver(window, now))
        return {
            attempts: 1,
            endsAt: addDuration(now, rule.windowLength),
        }
    return { attempts: window.attempts + 1, endsAt: window.endsAt }
}

/** Checked before counting: the attempt that reaches the limit is still allowed, the next one waits for the end of the window. */
export function checkAttemptAllowed(window: AttemptWindow | undefined, now: Instant, rule: AttemptRule): Result<void, TooManyAttempts> {
    if (window === undefined || isWindowOver(window, now) || window.attempts < rule.limit) return succeed(undefined)
    return fail({ ...failures.tooManyAttempts, retryAllowedAt: window.endsAt })
}

/** The `Retry-After` of the contract: whole seconds, rounded up so nobody retries too early, never less than 1. */
export function secondsToWait(retryAllowedAt: Instant, now: Instant): number {
    return Math.max(1, Math.ceil((retryAllowedAt - now) / MILLISECONDS_IN_A_SECOND))
}
