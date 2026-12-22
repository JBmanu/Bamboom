import type { Branded } from './branded.ts'

/** A length of time, in milliseconds: never added to another instant by mistake, nor taken for seconds. */
export type Duration = Branded<number, 'Duration'>
/** A moment, in milliseconds: what the clock of the service gives. */
export type Instant = Branded<number, 'Instant'>

/** Also turns a wait into the whole seconds of `Retry-After`. */
export const MILLISECONDS_IN_A_SECOND = 1000
const MILLISECONDS_IN_A_MINUTE = 60 * MILLISECONDS_IN_A_SECOND
const MINUTES_IN_A_DAY = 24 * 60

/** Trusted: only the clock and the database give instants, so nothing is checked. */
export function instantAt(milliseconds: number): Instant {
    return milliseconds as Instant
}

/** Seconds as a Duration: the unit of the wait before a new reset code. */
export function durationOfSeconds(seconds: number): Duration {
    return (seconds * MILLISECONDS_IN_A_SECOND) as Duration
}

/** Minutes as a Duration, so a number of minutes is never added to an instant as milliseconds. */
export function durationOfMinutes(minutes: number): Duration {
    return (minutes * MILLISECONDS_IN_A_MINUTE) as Duration
}

/** Days as a Duration: the unit of the session lifetime. */
export function durationOfDays(days: number): Duration {
    return durationOfMinutes(days * MINUTES_IN_A_DAY)
}

/** The only way to move in time: an instant plus a duration is a later instant. */
export function addDuration(instant: Instant, duration: Duration): Instant {
    return (duration + instant) as Instant
}
