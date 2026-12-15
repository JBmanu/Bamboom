import { describe, expect, it } from 'vitest'
import { createTypedPassword } from '../../../src/domain/account/typedPassword.ts'
import { createAccountTestBed, DECOY_PASSWORD_HASH, START, storeAdasAccount } from '../../support/accountTestBed.ts'
import { validEmail } from '../../support/accountValues.ts'

const FIFTEEN_MINUTES_IN_MILLISECONDS = 15 * 60 * 1000
const LOG_IN_LIMIT = 10

function typedPassword(rawPassword: string) {
    const password = createTypedPassword(rawPassword)
    if (!password.ok) throw new Error(`${rawPassword} should be a typed password`)
    return password.value
}

const adasEmail = validEmail('ada@example.com')
const rightCredentials = { email: adasEmail, password: typedPassword('correct horse') }
const wrongCredentials = { email: adasEmail, password: typedPassword('wrong horse') }

async function failLogIns(testBed: ReturnType<typeof createAccountTestBed>, times: number) {
    for (let failure = 0; failure < times; failure += 1) await testBed.logIn(wrongCredentials)
}

describe('logIn', () => {
    it('given the right email and password, when the person logs in, then they are signed in with a session stored under the hash of its token', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)

        const outcome = await testBed.logIn(rightCredentials)

        if (!outcome.ok) throw new Error('the log-in should succeed')
        expect(outcome.value.player).toEqual({ username: 'Ada_99', email: 'ada@example.com' })
        const session = await testBed.sessions.findSessionByTokenHash(testBed.sessionTokenHasher.hashSessionToken(outcome.value.sessionToken))
        expect(session?.accountId).toBe('account-of-ada')
    })

    it('given a person already signed in, when they log in again, then they get a new token, not the old one', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)
        const first = await testBed.logIn(rightCredentials)

        const second = await testBed.logIn(rightCredentials)

        if (!first.ok || !second.ok) throw new Error('both log-ins should succeed')
        expect(second.value.sessionToken).not.toBe(first.value.sessionToken)
    })

    it('given a wrong password, when the person logs in, then the answer is invalid-credentials and the failure is counted', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)

        const outcome = await testBed.logIn(wrongCredentials)

        expect(outcome).toEqual({ ok: false, failure: { code: 'invalid-credentials' } })
        expect(await testBed.attemptWindows.findAttemptWindow('log-in-by-email:ada@example.com')).toEqual({
            attempts: 1,
            endsAt: START + FIFTEEN_MINUTES_IN_MILLISECONDS,
        })
    })

    it('given an email with no account, when someone logs in with it, then the answer is the same as for a wrong password, and it is counted too', async () => {
        const testBed = createAccountTestBed()

        const outcome = await testBed.logIn({ email: validEmail('nobody@example.com'), password: typedPassword('correct horse') })

        expect(outcome).toEqual({ ok: false, failure: { code: 'invalid-credentials' } })
        expect((await testBed.attemptWindows.findAttemptWindow('log-in-by-email:nobody@example.com'))?.attempts).toBe(1)
    })

    it('given an email with no account, when someone logs in with it, then a password is still checked against the decoy hash, so it takes as long', async () => {
        const testBed = createAccountTestBed()

        await testBed.logIn({ email: validEmail('nobody@example.com'), password: typedPassword('correct horse') })

        expect(testBed.passwordHasher.checkedHashes).toEqual([DECOY_PASSWORD_HASH])
    })

    it('given ten failures within fifteen minutes, when the right password comes, then the email is blocked until the window ends and the password is not even checked', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)
        await failLogIns(testBed, LOG_IN_LIMIT)
        const checksBefore = testBed.passwordHasher.checkedHashes.length

        const outcome = await testBed.logIn(rightCredentials)

        expect(outcome).toEqual({ ok: false, failure: { code: 'too-many-attempts', retryAllowedAt: START + FIFTEEN_MINUTES_IN_MILLISECONDS } })
        expect(testBed.passwordHasher.checkedHashes).toHaveLength(checksBefore)
    })

    it('given nine failures, when the tenth attempt comes, then it is still checked', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)
        await failLogIns(testBed, LOG_IN_LIMIT - 1)

        const outcome = await testBed.logIn(rightCredentials)

        expect(outcome.ok).toBe(true)
    })

    it('given a blocked email, when its window ends, then the person can log in again', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)
        await failLogIns(testBed, LOG_IN_LIMIT)

        testBed.clock.moveTo(START + FIFTEEN_MINUTES_IN_MILLISECONDS)
        const outcome = await testBed.logIn(rightCredentials)

        expect(outcome.ok).toBe(true)
    })

    it('given some failures, when the person logs in, then the failures of that email are forgotten', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)
        await failLogIns(testBed, LOG_IN_LIMIT - 1)

        await testBed.logIn(rightCredentials)

        expect(await testBed.attemptWindows.findAttemptWindow('log-in-by-email:ada@example.com')).toBeUndefined()
    })

    it('given a blocked email, when another email logs in, then it is not blocked', async () => {
        const testBed = createAccountTestBed()
        await storeAdasAccount(testBed)
        for (let failure = 0; failure < LOG_IN_LIMIT; failure += 1) {
            await testBed.logIn({ email: validEmail('grace@example.com'), password: typedPassword('anything') })
        }

        const outcome = await testBed.logIn(rightCredentials)

        expect(outcome.ok).toBe(true)
    })
})
