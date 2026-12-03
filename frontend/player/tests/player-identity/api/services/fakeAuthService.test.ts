import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeAuthService } from '../../../../src/player-identity/api/services/fakeAuthService.ts'
import { failures, tooManyAttemptsUntil } from '../../../../src/player-identity/errors/failures.ts'
import { fail, succeed } from '../../../../src/player-identity/errors/result.ts'
import { contractFixtures, describeAuthServiceContract } from '../authServiceContract.ts'
import { googleSignInStatuses } from '../../../../src/player-identity/api/services/authService.ts'
import fc from 'fast-check'

const WRONG_RESET_CODE = '000000'
const anotherEmail = 'grace@example.com'

const { account, resetCode } = contractFixtures
const ada = { username: account.username, email: account.email }
const adaCredentials = { email: account.email, password: account.password }
const WRONG_PASSWORD = 'wrongPassword'
const wrongPasswordCredentials = { email: account.email, password: WRONG_PASSWORD }

describeAuthServiceContract('fake adapter', (fixtures) =>
    createFakeAuthService({
        accounts: [fixtures.account],
        resetCode: fixtures.resetCode,
        googleEmail: fixtures.googleEmail
    })
)

const NEW_PASSWORD = 'newPassword'

describe('fake adapter: what only the fake does', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('answers only after the latency it was given', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ latencyMs: 200 })
        let hasAnswered = false

        const answer = service.fetchCurrentPlayer().then((result) => {
            hasAnswered = true
            return result
        })
        await vi.advanceTimersByTimeAsync(199)
        expect(hasAnswered).toBe(false)
        await vi.advanceTimersByTimeAsync(1)

        expect(hasAnswered).toBe(true)
        expect(await answer).toEqual(succeed(undefined))
    })

    it('fails the next call with the failure it was given, changes nothing, and works again after it', async () => {
        const service = createFakeAuthService({ accounts: [account] })
        service.failNextCall(failures.networkUnreachable)

        expect(await service.logIn(adaCredentials)).toEqual(fail(failures.networkUnreachable))
        expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
        expect(await service.logIn(adaCredentials)).toEqual(
            succeed({
                username: account.username,
                email: account.email
            })
        )
    })

    it('tells an expired code from a wrong one', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ accounts: [account], resetCode, resetCodeLifetimeMs: 1_000 })
        await service.requestResetCode({ email: account.email })

        await vi.advanceTimersByTimeAsync(1_001)

        expect(await service.confirmResetCode({ code: resetCode })).toEqual(fail(failures.resetCodeExpired))
    })

    it('when the proof lifetime has passed, setting the password fails with resetProofExpired', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ accounts: [account], resetProofLifetimeMs: 1_000 })
        await service.requestResetCode({ email: account.email })
        await service.confirmResetCode({ code: resetCode })
        await vi.advanceTimersByTimeAsync(1_001)

        expect(await service.setNewPassword({ password: NEW_PASSWORD })).toEqual(fail(failures.resetProofExpired))
    })

    it('when the code is confirmed late, the proof lifetime counts from the confirmation, not from the request', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ accounts: [account], resetProofLifetimeMs: 1_000 })
        await service.requestResetCode({ email: account.email })
        await vi.advanceTimersByTimeAsync(900)
        await service.confirmResetCode({ code: resetCode })
        await vi.advanceTimersByTimeAsync(900)

        expect(await service.setNewPassword({ password: NEW_PASSWORD })).toEqual(succeed(undefined))
    })

    it('when the proof has expired, the old password keeps working', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ accounts: [account], resetProofLifetimeMs: 1_000 })
        await service.requestResetCode({ email: account.email })
        await service.confirmResetCode({ code: resetCode })
        await vi.advanceTimersByTimeAsync(1_001)

        const newCredentials = { ...adaCredentials, password: NEW_PASSWORD }
        await service.setNewPassword({ password: newCredentials.password })
        expect(await service.logIn(adaCredentials)).toEqual(succeed(ada))
        expect(await service.logIn(newCredentials)).toEqual(fail(failures.invalidCredentials))
    })

    it('when the resend wait is over, a new code request is accepted', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ accounts: [account], resetCodeResendWaitMs: 1_000 })
        const requestedAt = Date.now()
        await service.requestResetCode({ email: account.email })

        await vi.advanceTimersByTimeAsync(999)
        expect(await service.requestResetCode({ email: account.email })).toEqual(fail(tooManyAttemptsUntil(requestedAt + 1_000)))
        await vi.advanceTimersByTimeAsync(1)
        expect(await service.requestResetCode({ email: account.email })).toEqual(succeed({ resendAllowedAt: Date.now() + 1_000 }))
    })

    it('when wrong codes blocked a reset, asking again does not renew it until it would have expired', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({
            accounts: [account],
            resetCode,
            maxWrongResetCodes: 1,
            resetCodeResendWaitMs: 1_000,
            resetCodeLifetimeMs: 10_000
        })
        const requestedAt = Date.now()
        await service.requestResetCode({ email: account.email })
        await service.confirmResetCode({ code: WRONG_RESET_CODE })

        await vi.advanceTimersByTimeAsync(1_001)
        expect(await service.requestResetCode({ email: account.email })).toEqual(fail(tooManyAttemptsUntil(requestedAt + 10_000)))
        await vi.advanceTimersByTimeAsync(8_998)
        expect(await service.requestResetCode({ email: account.email })).toEqual(fail(tooManyAttemptsUntil(requestedAt + 10_000)))
        await vi.advanceTimersByTimeAsync(1)
        expect(await service.requestResetCode({ email: account.email })).toEqual(succeed({ resendAllowedAt: Date.now() + 1_000 }))
        expect(await service.confirmResetCode({ code: resetCode })).toEqual(succeed(undefined))
    })

    it('when a reset is blocked, asking for another email in between does not free it', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({
            accounts: [account],
            maxWrongResetCodes: 1,
            resetCodeResendWaitMs: 1_000,
            resetCodeLifetimeMs: 10_000
        })
        const requestedAt = Date.now()
        await service.requestResetCode({ email: account.email })
        await service.confirmResetCode({ code: WRONG_RESET_CODE })

        expect(await service.requestResetCode({ email: anotherEmail })).toEqual(succeed({ resendAllowedAt: requestedAt + 1_000 }))
        await vi.advanceTimersByTimeAsync(1_001)

        expect(await service.requestResetCode({ email: account.email })).toEqual(fail(tooManyAttemptsUntil(requestedAt + 10_000)))
    })

    it('when the Google window is closed, the trip ends cancelled and the next trip works', async () => {
        const service = createFakeAuthService()
        service.closeNextGoogleWindow()

        expect(await service.continueWithGoogle()).toEqual(fail(failures.googleSignInCancelled))
        expect(await service.fetchPendingGoogleProfile()).toEqual(succeed(undefined))
        expect(await service.continueWithGoogle()).toEqual(succeed({ status: googleSignInStatuses.profileToComplete }))
    })

    it('when the next call is made to fail, the trip to Google ends with that failure and nothing is left pending', async () => {
        const service = createFakeAuthService()
        service.failNextCall(failures.networkUnreachable)

        expect(await service.continueWithGoogle()).toEqual(fail(failures.networkUnreachable))
        expect(await service.fetchPendingGoogleProfile()).toEqual(succeed(undefined))
    })

    it('does not share its accounts with another fake', async () => {
        const first = createFakeAuthService()
        const second = createFakeAuthService()

        await first.register({ username: 'grace', email: 'grace@example.com', password: 'another-horse-7' })

        expect(
            await second.logIn({
                email: 'grace@example.com',
                password: 'another-horse-7'
            })
        ).toEqual(fail(failures.invalidCredentials))
    })

    it('blocks the log-in once the failed attempts reach the limit it was given', async () => {
        vi.useFakeTimers()
        const maxFailedLogIns = 3
        const service = createFakeAuthService({ accounts: [account], maxFailedLogIns, logInLockoutMs: 1_000 })
        for (let attempt = 0; attempt < maxFailedLogIns; attempt++) {
            expect(await service.logIn(wrongPasswordCredentials)).toEqual(fail(failures.invalidCredentials))
        }

        expect(await service.logIn(adaCredentials)).toEqual(fail(tooManyAttemptsUntil(Date.now() + 1_000)))
    })

    it('lets the person log in again once the lockout is over', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ accounts: [account], maxFailedLogIns: 1, logInLockoutMs: 1_000 })
        const lockedAt = Date.now()

        expect(await service.logIn(wrongPasswordCredentials)).toEqual(fail(failures.invalidCredentials))
        await vi.advanceTimersByTimeAsync(999)
        expect(await service.logIn(adaCredentials)).toEqual(fail(tooManyAttemptsUntil(lockedAt + 1_000)))
        await vi.advanceTimersByTimeAsync(1)
        expect(await service.logIn(adaCredentials)).toEqual(succeed(ada))
    })

    it('forgets the failed attempts after a successful log-in', async () => {
        const service = createFakeAuthService({ accounts: [account], maxFailedLogIns: 2 })
        await service.logIn(wrongPasswordCredentials)
        await service.logIn(adaCredentials)
        await service.logOut()

        await service.logIn(wrongPasswordCredentials)

        expect(await service.logIn(adaCredentials)).toEqual(succeed(ada))
    })

    it('counts the failed attempts of each email on its own', async () => {
        const service = createFakeAuthService({ accounts: [account], maxFailedLogIns: 1 })

        expect(
            await service.logIn({
                email: 'grace@example.com',
                password: 'try'
            })
        ).toEqual(fail(failures.invalidCredentials))
        expect(await service.logIn(adaCredentials)).toEqual(succeed(ada))
    })

    it('does not count a call that failed on the way to the server', async () => {
        const service = createFakeAuthService({ accounts: [account], maxFailedLogIns: 1 })
        service.failNextCall(failures.networkUnreachable)

        expect(await service.logIn(wrongPasswordCredentials)).toEqual(fail(failures.networkUnreachable))
        expect(await service.logIn(adaCredentials)).toEqual(succeed(ada))
    })

    it('given a blocked log-in, when the email tries again at any moment of the lockout, then the refusal names the same future end', async () => {
        vi.useFakeTimers({ toFake: ['Date'] })
        const lockoutMs = 60_000
        await fc.assert(
            fc.asyncProperty(fc.integer({ min: 0, max: lockoutMs - 1 }), async (elapsedMs) => {
                const service = createFakeAuthService({
                    accounts: [account],
                    maxFailedLogIns: 1,
                    logInLockoutMs: lockoutMs
                })
                const lockedAt = Date.now()
                await service.logIn(wrongPasswordCredentials)
                vi.setSystemTime(lockedAt + elapsedMs)
                const answer = await service.logIn(adaCredentials)

                expect(answer).toEqual(fail(tooManyAttemptsUntil(lockedAt + lockoutMs)))
            })
        )
    })

    it('given a reset blocked by wrong codes, when the email asks again at any moment of the block, then the refusal names the end of the code', async () => {
        vi.useFakeTimers({ toFake: ['Date'] })
        const lifetimeMs = 10_000
        await fc.assert(
            fc.asyncProperty(fc.integer({ min: 0, max: lifetimeMs - 1 }), async (elapsedMs) => {
                const service = createFakeAuthService({
                    accounts: [account],
                    resetCode,
                    maxWrongResetCodes: 1,
                    resetCodeResendWaitMs: 1_000,
                    resetCodeLifetimeMs: lifetimeMs
                })
                const requestedAt = Date.now()
                await service.requestResetCode({ email: account.email })
                await service.confirmResetCode({ code: WRONG_RESET_CODE })
                vi.setSystemTime(requestedAt + elapsedMs)
                const answer = await service.requestResetCode({ email: account.email })
                expect(answer).toEqual(fail(tooManyAttemptsUntil(requestedAt + lifetimeMs)))
            })
        )
    })

    it('given a reset blocked by wrong codes, when its code has expired, then the right code is refused as expired', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({
            accounts: [account],
            resetCode,
            maxWrongResetCodes: 1,
            resetCodeLifetimeMs: 1_000
        })
        await service.requestResetCode({ email: account.email })
        await service.confirmResetCode({ code: WRONG_RESET_CODE })
        await vi.advanceTimersByTimeAsync(1_000)

        expect(await service.confirmResetCode({ code: resetCode })).toEqual(fail(failures.resetCodeExpired))
    })

    it('given a resend wait, when a code is sent, then the moment to ask again is that wait from now', async () => {
        vi.useFakeTimers()
        const service = createFakeAuthService({ accounts: [account], resetCodeResendWaitMs: 45_000 })

        expect(await service.requestResetCode({ email: account.email })).toEqual(succeed({ resendAllowedAt: Date.now() + 45_000 }))
    })
})
