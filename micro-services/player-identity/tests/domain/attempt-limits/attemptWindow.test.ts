import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { checkAttemptAllowed, countAttempt, LOG_IN_BY_EMAIL, REQUEST_RESET_CODE_BY_EMAIL, secondsToWait } from '../../../src/domain/attempt-limits/attemptWindow.ts'
import { durationOfMinutes, instantAt } from '../../../src/domain/shared/time.ts'

const FIFTEEN_MINUTES_IN_MILLISECONDS = 15 * 60 * 1000

/** Any rule a service could choose: from 1 to 20 attempts in 1 to 60 minutes. */
const anyRule = fc.record({
    limit: fc.integer({ min: 1, max: 20 }),
    windowLength: fc.integer({ min: 1, max: 60 }).map(durationOfMinutes),
})

/** Any moment of the next ten years, in milliseconds. */
const anyMoment = fc.integer({ min: 0, max: 10 * 365 * 24 * 60 * 60 * 1000 })

/** Counts `attempts` attempts, all at `moment`. */
function windowAfter(attempts: number, moment: number, rule: Parameters<typeof countAttempt>[2]) {
    let window: ReturnType<typeof countAttempt> | undefined
    for (let attempt = 0; attempt < attempts; attempt++) window = countAttempt(window, instantAt(moment), rule)
    return window
}

describe('the rule of failed log-ins for one email', () => {
    it('given the standards, then 10 failed log-ins are allowed every 15 minutes', () => {
        expect(LOG_IN_BY_EMAIL).toEqual({ limit: 10, windowLength: FIFTEEN_MINUTES_IN_MILLISECONDS })
    })
})

describe('the rule of reset code requests for one email', () => {
    it('given the limit OWASP asks for on reset requests, then 5 requests are allowed every hour', () => {
        expect(REQUEST_RESET_CODE_BY_EMAIL).toEqual({ limit: 5, windowLength: 60 * 60 * 1000 })
    })
})

describe('AttemptWindow', () => {
    it('given no attempt yet, when the first one is counted, then a window opens that ends one window length later', () => {
        const rule = { limit: 3, windowLength: durationOfMinutes(15) }

        expect(countAttempt(undefined, instantAt(1_000), rule)).toEqual({ attempts: 1, endsAt: instantAt(1_000 + FIFTEEN_MINUTES_IN_MILLISECONDS) })
    })

    it('given an open window, when another attempt is counted, then the count grows and the end stays where it was', () => {
        const rule = { limit: 3, windowLength: durationOfMinutes(15) }
        const openWindow = countAttempt(undefined, instantAt(1_000), rule)

        expect(countAttempt(openWindow, instantAt(2_000), rule)).toEqual({ attempts: 2, endsAt: openWindow.endsAt })
    })

    it('given fewer attempts than the limit, whatever the rule, then the next attempt is allowed', () => {
        fc.assert(
            fc.property(anyRule, anyMoment, fc.nat(), (rule, moment, extraAttempts) => {
                const attemptsBelowTheLimit = extraAttempts % rule.limit
                expect(checkAttemptAllowed(windowAfter(attemptsBelowTheLimit, moment, rule), instantAt(moment), rule).ok).toBe(true)
            }),
        )
    })

    it('given the limit reached, at any moment before the window ends, then the attempt is refused until the end of the window', () => {
        fc.assert(
            fc.property(anyRule, anyMoment, fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), (rule, moment, shareOfTheWindow) => {
                const blockedWindow = windowAfter(rule.limit, moment, rule)
                if (blockedWindow === undefined) throw new Error('a rule has at least one attempt')
                const laterMoment = instantAt(moment + Math.floor(shareOfTheWindow * rule.windowLength))

                const refusal = checkAttemptAllowed(blockedWindow, laterMoment, rule)

                expect(refusal).toEqual({ ok: false, failure: { code: 'too-many-attempts', retryAllowedAt: blockedWindow.endsAt } })
                expect(blockedWindow.endsAt).toBeGreaterThan(laterMoment)
            }),
        )
    })

    it('given the limit reached, at the very millisecond the window ends, then the attempt is allowed again', () => {
        const rule = { limit: 1, windowLength: durationOfMinutes(15) }
        const blockedWindow = countAttempt(undefined, instantAt(1_000), rule)

        expect(checkAttemptAllowed(blockedWindow, blockedWindow.endsAt, rule).ok).toBe(true)
        expect(countAttempt(blockedWindow, blockedWindow.endsAt, rule)).toEqual({ attempts: 1, endsAt: instantAt(blockedWindow.endsAt + FIFTEEN_MINUTES_IN_MILLISECONDS) })
    })

    it('given the limit reached, from the moment the window ends, then attempts are allowed again', () => {
        fc.assert(
            fc.property(anyRule, anyMoment, fc.nat({ max: 24 * 60 * 60 * 1000 }), (rule, moment, delayAfterTheEnd) => {
                const blockedWindow = windowAfter(rule.limit, moment, rule)
                if (blockedWindow === undefined) throw new Error('a rule has at least one attempt')

                expect(checkAttemptAllowed(blockedWindow, instantAt(blockedWindow.endsAt + delayAfterTheEnd), rule).ok).toBe(true)
            }),
        )
    })

    it('given a window that ended, when an attempt is counted, then a new window opens with that single attempt', () => {
        fc.assert(
            fc.property(anyRule, anyMoment, fc.nat({ max: 24 * 60 * 60 * 1000 }), (rule, moment, delayAfterTheEnd) => {
                const endedWindow = windowAfter(rule.limit, moment, rule)
                if (endedWindow === undefined) throw new Error('a rule has at least one attempt')
                const newMoment = endedWindow.endsAt + delayAfterTheEnd

                expect(countAttempt(endedWindow, instantAt(newMoment), rule)).toEqual({ attempts: 1, endsAt: newMoment + rule.windowLength })
            }),
        )
    })
})

describe('secondsToWait', () => {
    it('given any wait still to come, then it is a whole number of seconds, at least 1, never shorter than the real wait', () => {
        fc.assert(
            fc.property(anyMoment, fc.integer({ min: 1, max: 24 * 60 * 60 * 1000 }), (moment, millisecondsLeft) => {
                const seconds = secondsToWait(instantAt(moment + millisecondsLeft), instantAt(moment))

                expect(Number.isInteger(seconds)).toBe(true)
                expect(seconds).toBeGreaterThanOrEqual(1)
                expect(seconds * 1000).toBeGreaterThanOrEqual(millisecondsLeft)
                expect((seconds - 1) * 1000).toBeLessThan(millisecondsLeft)
            }),
        )
    })

    it('given a wait of a few milliseconds, then it is 1 second, never 0', () => {
        expect(secondsToWait(instantAt(1_001), instantAt(1_000))).toBe(1)
    })

    it('given a moment to retry already past, when a refusal is still answered, then the wait is 1 second, as the contract allows no less', () => {
        expect(secondsToWait(instantAt(1_000), instantAt(5_000))).toBe(1)
    })
})
