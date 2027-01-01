import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { accountIdFrom } from '../../../src/domain/account/account.ts'
import {
    type ConfirmedPasswordReset,
    checkCodeRequestAllowed,
    checkNewPasswordAllowed,
    checkResetCode,
    type RequestedPasswordReset,
    startPasswordReset,
} from '../../../src/domain/password-reset/passwordReset.ts'
import { resetCodeHashFrom } from '../../../src/domain/password-reset/resetCode.ts'
import { resetTokenHashFrom } from '../../../src/domain/password-reset/resetToken.ts'
import { fail, succeed } from '../../../src/domain/shared/errors/result.ts'
import { instantAt } from '../../../src/domain/shared/time.ts'
import { ADA } from '../../support/testIdentities.ts'
import { HOUR, MINUTE, SECOND } from '../../support/timeUnits.ts'
import { validEmail } from '../../support/validValues.ts'

const ADA_EMAIL = validEmail(ADA.email)
const ADA_ACCOUNT = accountIdFrom('account-ada')
const TOKEN_HASH = resetTokenHashFrom('hash-of-the-reset-token')
const CODE_HASH = resetCodeHashFrom('signature-of-the-code')
const REQUESTED_AT = 1_000_000

/** A reset of Ada's account, requested at REQUESTED_AT; `changes` sets any field, as plain data. */
function requestedReset(changes: Partial<RequestedPasswordReset> = {}): RequestedPasswordReset {
    const reset = startPasswordReset({ email: ADA_EMAIL, accountId: ADA_ACCOUNT, tokenHash: TOKEN_HASH, codeHash: CODE_HASH, now: instantAt(REQUESTED_AT) })
    return { ...reset, ...changes }
}

/** Ada's reset, confirmed `minutesAfterTheRequest` minutes after it was requested. */
function confirmedReset(minutesAfterTheRequest = 2): ConfirmedPasswordReset {
    const confirmedAt = REQUESTED_AT + minutesAfterTheRequest * MINUTE
    return {
        phase: 'confirmed',
        email: ADA_EMAIL,
        accountId: ADA_ACCOUNT,
        tokenHash: TOKEN_HASH,
        requestedAt: instantAt(REQUESTED_AT),
        proofExpiresAt: instantAt(confirmedAt + 10 * MINUTE),
        keptUntil: instantAt(confirmedAt + 30 * MINUTE),
    }
}

const tooManyAttemptsUntil = (retryAllowedAt: number) => ({ code: 'too-many-attempts', retryAllowedAt })

/** A moment from the request up to, not including, `millisecondsAfterTheRequest` later. */
const momentBefore = (millisecondsAfterTheRequest: number) => fc.integer({ min: REQUESTED_AT, max: REQUESTED_AT + millisecondsAfterTheRequest - 1 })
/** A moment from `millisecondsAfterTheRequest` after the request, up to a day later. */
const momentFrom = (millisecondsAfterTheRequest: number) =>
    fc.integer({ min: REQUESTED_AT + millisecondsAfterTheRequest, max: REQUESTED_AT + millisecondsAfterTheRequest + 24 * HOUR })

describe('startPasswordReset', () => {
    it('given a registered email, when a reset starts, then its code lasts 10 minutes, no code is wrong yet and it is kept 30 minutes', () => {
        expect(requestedReset()).toEqual({
            phase: 'requested',
            email: ADA_EMAIL,
            accountId: ADA_ACCOUNT,
            tokenHash: TOKEN_HASH,
            codeHash: CODE_HASH,
            requestedAt: REQUESTED_AT,
            codeExpiresAt: REQUESTED_AT + 10 * MINUTE,
            wrongCodeCount: 0,
            keptUntil: REQUESTED_AT + 30 * MINUTE,
        })
    })

    it('given an email nobody uses, when a reset starts, then it exists all the same, without an account', () => {
        const reset = startPasswordReset({ email: ADA_EMAIL, accountId: undefined, tokenHash: TOKEN_HASH, codeHash: CODE_HASH, now: instantAt(REQUESTED_AT) })

        expect(reset).toEqual(requestedReset({ accountId: undefined }))
    })
})

describe('checkCodeRequestAllowed', () => {
    it('given an email that never asked for a code, when it asks, then it is allowed', () => {
        expect(checkCodeRequestAllowed({ previousReset: undefined, requestWindow: undefined, now: instantAt(REQUESTED_AT) })).toEqual(succeed(undefined))
    })

    it('given a code just sent, whatever its wrong codes, at any moment of the next 60 seconds, when another is asked, then it waits for the 60 seconds', async () => {
        const previousResets = fc.oneof(
            fc.integer({ min: 0, max: 10 }).map((wrongCodeCount) => requestedReset({ wrongCodeCount })),
            fc.constant(confirmedReset(0)),
        )
        await fc.assert(
            fc.property(previousResets, momentBefore(60 * SECOND), (previousReset, moment) => {
                expect(checkCodeRequestAllowed({ previousReset, requestWindow: undefined, now: instantAt(moment) })).toEqual(fail(tooManyAttemptsUntil(REQUESTED_AT + 60 * SECOND)))
            }),
        )
    })

    it('given a code sent, at the very millisecond the 60 seconds end, when another is asked, then it is allowed', () => {
        expect(checkCodeRequestAllowed({ previousReset: requestedReset(), requestWindow: undefined, now: instantAt(REQUESTED_AT + 60 * SECOND) })).toEqual(succeed(undefined))
    })

    it('given a code blocked by 5 wrong codes, at any moment from the end of the 60 seconds, when another is asked, then it is allowed without waiting for the expiry', async () => {
        await fc.assert(
            fc.property(momentFrom(60 * SECOND), (moment) => {
                const blockedReset = requestedReset({ wrongCodeCount: 5 })

                expect(checkCodeRequestAllowed({ previousReset: blockedReset, requestWindow: undefined, now: instantAt(moment) })).toEqual(succeed(undefined))
            }),
        )
    })

    it('given a code blocked by 5 wrong codes, at the very millisecond the 60 seconds end, when another is asked, then it is allowed', () => {
        const blockedReset = requestedReset({ wrongCodeCount: 5 })

        expect(checkCodeRequestAllowed({ previousReset: blockedReset, requestWindow: undefined, now: instantAt(REQUESTED_AT + 60 * SECOND) })).toEqual(succeed(undefined))
    })

    it('given the 5 requests of the hour used, with or without a code to wait for, when another is asked, then it waits for the later end', async () => {
        await fc.assert(
            fc.property(fc.integer({ min: 1, max: HOUR }), momentBefore(60 * SECOND), fc.boolean(), (hourEndsAfter, moment, isWaitingForResend) => {
                const requestWindow = { attempts: 5, endsAt: instantAt(REQUESTED_AT + hourEndsAfter) }
                const previousReset = isWaitingForResend ? requestedReset() : undefined
                const latestEnd = Math.max(requestWindow.endsAt, isWaitingForResend ? REQUESTED_AT + 60 * SECOND : 0)
                fc.pre(moment < requestWindow.endsAt)

                expect(checkCodeRequestAllowed({ previousReset, requestWindow, now: instantAt(moment) })).toEqual(fail(tooManyAttemptsUntil(latestEnd)))
            }),
        )
    })

    it('given 4 requests in the hour and no code to wait for, when another is asked, then it is allowed', () => {
        const requestWindow = { attempts: 4, endsAt: instantAt(REQUESTED_AT + HOUR) }

        expect(checkCodeRequestAllowed({ previousReset: undefined, requestWindow, now: instantAt(REQUESTED_AT) })).toEqual(succeed(undefined))
    })
})

describe('checkResetCode', () => {
    it('given the right code before it expires, when it is checked, then the reset is confirmed and the proof lasts 10 minutes', () => {
        const confirmedAt = REQUESTED_AT + 2 * MINUTE

        expect(checkResetCode({ reset: requestedReset(), codeMatches: true, now: instantAt(confirmedAt) })).toEqual({
            outcome: 'confirmed',
            reset: confirmedReset(2),
        })
    })

    it('given fewer than 5 wrong codes, at any moment before the expiry, when a wrong code is checked, then one more wrong code is kept', async () => {
        await fc.assert(
            fc.property(fc.integer({ min: 0, max: 4 }), momentBefore(10 * MINUTE), (wrongCodeCount, moment) => {
                const reset = requestedReset({ wrongCodeCount })

                expect(checkResetCode({ reset, codeMatches: false, now: instantAt(moment) })).toEqual({
                    outcome: 'wrong-code',
                    reset: { ...reset, wrongCodeCount: wrongCodeCount + 1 },
                })
            }),
        )
    })

    it('given a reset of an email nobody uses, when even the right code is checked, then it is a wrong code', () => {
        const reset = requestedReset({ accountId: undefined })

        expect(checkResetCode({ reset, codeMatches: true, now: instantAt(REQUESTED_AT) })).toEqual({
            outcome: 'wrong-code',
            reset: { ...reset, wrongCodeCount: 1 },
        })
    })

    it('given 5 wrong codes, at any moment before the expiry, when any code is checked, then it waits for the expiry', async () => {
        await fc.assert(
            fc.property(fc.boolean(), momentBefore(10 * MINUTE), (codeMatches, moment) => {
                expect(checkResetCode({ reset: requestedReset({ wrongCodeCount: 5 }), codeMatches, now: instantAt(moment) })).toEqual({
                    outcome: 'refused',
                    failure: tooManyAttemptsUntil(REQUESTED_AT + 10 * MINUTE),
                })
            }),
        )
    })

    it('given a code that expired, whatever the codes tried before, when any code is checked, then it is told as expired (D6)', async () => {
        await fc.assert(
            fc.property(fc.integer({ min: 0, max: 10 }), fc.boolean(), momentFrom(10 * MINUTE), (wrongCodeCount, codeMatches, moment) => {
                expect(checkResetCode({ reset: requestedReset({ wrongCodeCount }), codeMatches, now: instantAt(moment) })).toEqual({
                    outcome: 'refused',
                    failure: { code: 'reset-code-expired' },
                })
            }),
        )
    })

    it('given a blocked code, at the very millisecond it expires, when the right code is checked, then it is told as expired, not blocked', () => {
        const reset = requestedReset({ wrongCodeCount: 5 })

        expect(checkResetCode({ reset, codeMatches: true, now: reset.codeExpiresAt })).toEqual({ outcome: 'refused', failure: { code: 'reset-code-expired' } })
    })

    it('given a code already confirmed, when it is checked again, then it is refused as invalid: a code works once', () => {
        expect(checkResetCode({ reset: confirmedReset(), codeMatches: true, now: instantAt(REQUESTED_AT + 3 * MINUTE) })).toEqual({
            outcome: 'refused',
            failure: { code: 'reset-code-invalid' },
        })
    })
})

describe('checkNewPasswordAllowed', () => {
    it('given no reset at all, when a new password is chosen, then the proof is expired: the browser drops the cookie when it is over', () => {
        expect(checkNewPasswordAllowed(undefined, instantAt(REQUESTED_AT))).toEqual(fail({ code: 'reset-proof-expired' }))
    })

    it('given a reset whose code is not confirmed yet, when a new password is chosen, then the reset is not confirmed', () => {
        expect(checkNewPasswordAllowed(requestedReset(), instantAt(REQUESTED_AT))).toEqual(fail({ code: 'reset-not-confirmed' }))
    })

    it('given a confirmed reset, at any moment before its proof expires, when a new password is chosen, then the reset allows it', async () => {
        const reset = confirmedReset(2)
        await fc.assert(
            fc.property(fc.integer({ min: REQUESTED_AT + 2 * MINUTE, max: reset.proofExpiresAt - 1 }), (moment) => {
                expect(checkNewPasswordAllowed(reset, instantAt(moment))).toEqual(succeed(reset))
            }),
        )
    })

    it('given a confirmed reset, at the very millisecond its proof expires, when a new password is chosen, then the proof is expired', () => {
        const reset = confirmedReset(2)

        expect(checkNewPasswordAllowed(reset, reset.proofExpiresAt)).toEqual(fail({ code: 'reset-proof-expired' }))
    })
})
