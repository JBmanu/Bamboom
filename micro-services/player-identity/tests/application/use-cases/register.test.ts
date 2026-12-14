import { describe, expect, it } from 'vitest'
import { createAccountTestBed, START } from '../../support/accountTestBed.ts'
import { validEmail, validNewPassword, validUsername } from '../../support/accountValues.ts'
import { fakeSessionToken } from '../../support/fakeTechnicalPorts.ts'

const SEVEN_DAYS_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000
const adaRegistration = { email: validEmail('ada@example.com'), username: validUsername('Ada_99'), password: validNewPassword('correct horse') }

describe('register', () => {
    it('given a free email and nickname, when the person registers, then the account keeps the hash of the password, never the password', async () => {
        const testBed = createAccountTestBed()

        await testBed.register(adaRegistration)

        expect(await testBed.accounts.findAccountByEmail(validEmail('ada@example.com'))).toEqual({
            id: 'account-1',
            email: 'ada@example.com',
            username: 'Ada_99',
            passwordHash: 'hashed(correct horse)',
            registeredAt: START,
        })
    })

    it('given a free email and nickname, when the person registers, then they are signed in with a seven-day session stored under the hash of its token', async () => {
        const testBed = createAccountTestBed()

        const outcome = await testBed.register(adaRegistration)

        if (!outcome.ok) throw new Error('the registration should succeed')
        expect(outcome.value.player).toEqual({ username: 'Ada_99', email: 'ada@example.com' })
        expect(await testBed.sessions.findSessionByTokenHash(testBed.sessionTokenHasher.hashSessionToken(outcome.value.sessionToken))).toEqual({
            tokenHash: `sha256(${outcome.value.sessionToken})`,
            accountId: 'account-1',
            expiresAt: START + SEVEN_DAYS_IN_MILLISECONDS,
        })
    })

    it('given a password built on the nickname, when the person registers, then it is refused as too common and nothing is stored', async () => {
        const testBed = createAccountTestBed()

        const outcome = await testBed.register({ ...adaRegistration, password: validNewPassword('ada_99_rocks') })

        expect(outcome).toEqual({ ok: false, failure: { code: 'password-too-common' } })
        expect(await testBed.accounts.findAccountByEmail(adaRegistration.email)).toBeUndefined()
    })

    it('given an email already registered, when someone registers with it, then it is refused and no session is opened', async () => {
        const testBed = createAccountTestBed()
        await testBed.register(adaRegistration)

        const outcome = await testBed.register({ ...adaRegistration, username: validUsername('someone_else') })

        expect(outcome).toEqual({ ok: false, failure: { code: 'email-already-registered' } })
        expect(await testBed.sessions.findSessionByTokenHash(testBed.sessionTokenHasher.hashSessionToken(fakeSessionToken(2)))).toBeUndefined()
    })

    it('given a nickname already taken in another letter case, when someone registers with it, then it is refused', async () => {
        const testBed = createAccountTestBed()
        await testBed.register(adaRegistration)

        const outcome = await testBed.register({ ...adaRegistration, email: validEmail('grace@example.com'), username: validUsername('ADA_99') })

        expect(outcome).toEqual({ ok: false, failure: { code: 'username-already-taken' } })
    })
})
