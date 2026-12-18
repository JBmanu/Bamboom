import { describe, expect, it } from 'vitest'
import { createAccountTestBed, START } from '../../support/accountTestBed.ts'
import { fakeSessionToken } from '../../support/fakeTechnicalPorts.ts'
import { ADA, ADA_AS_PLAYER, GRACE } from '../../support/testIdentities.ts'
import { DAY } from '../../support/timeUnits.ts'
import { validEmail, validNewPassword, validUsername } from '../../support/validValues.ts'

const SEVEN_DAYS = 7 * DAY
const adaRegistration = { email: validEmail(ADA.email), username: validUsername(ADA.username), password: validNewPassword(ADA.password) }

describe('register', () => {
    it('given a free email and nickname, when the person registers, then the account keeps the hash of the password, never the password', async () => {
        const testBed = createAccountTestBed()

        await testBed.register(adaRegistration)

        expect(await testBed.accounts.findAccountByEmail(validEmail(ADA.email))).toEqual({
            id: 'account-1',
            email: ADA.email,
            username: ADA.username,
            passwordHash: `hashed(${ADA.password})`,
            registeredAt: START,
        })
    })

    it('given a free email and nickname, when the person registers, then they are signed in with a seven-day session stored under the hash of its token', async () => {
        const testBed = createAccountTestBed()

        const outcome = await testBed.register(adaRegistration)

        if (!outcome.ok) throw new Error('the registration should succeed')
        expect(outcome.value.player).toEqual(ADA_AS_PLAYER)
        expect(await testBed.sessions.findSessionByTokenHash(testBed.sessionTokenHasher.hashSessionToken(outcome.value.sessionToken))).toEqual({
            tokenHash: `sha256(${outcome.value.sessionToken})`,
            accountId: 'account-1',
            expiresAt: START + SEVEN_DAYS,
        })
    })

    it('given a password built on the nickname, when the person registers, then it is refused as too common and nothing is stored', async () => {
        const testBed = createAccountTestBed()

        const outcome = await testBed.register({ ...adaRegistration, password: validNewPassword(`${ADA.username.toLowerCase()}_rocks`) })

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

        const outcome = await testBed.register({ ...adaRegistration, email: validEmail(GRACE.email), username: validUsername(ADA.username.toUpperCase()) })

        expect(outcome).toEqual({ ok: false, failure: { code: 'username-already-taken' } })
    })
})
