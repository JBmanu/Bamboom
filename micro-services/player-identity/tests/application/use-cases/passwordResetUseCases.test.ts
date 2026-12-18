import { describe, expect, it } from 'vitest'
import { accountIdFrom } from '../../../src/domain/account/account.ts'
import { createNewPassword } from '../../../src/domain/account/newPassword.ts'
import { openSession } from '../../../src/domain/session/session.ts'
import { sessionTokenHashFrom } from '../../../src/domain/session/sessionToken.ts'
import { durationOfMinutes, instantAt } from '../../../src/domain/shared/time.ts'
import { START, storeAdasAccount } from '../../support/accountTestBed.ts'
import { validEmail } from '../../support/accountValues.ts'
import { fakeResetCode, fakeResetToken, neverAnsweringMailer, RecordingMailer } from '../../support/fakeTechnicalPorts.ts'
import { createPasswordResetTestBed, type PasswordResetTestBed } from '../../support/passwordResetTestBed.ts'
import { HOUR, MINUTE, SECOND } from '../../support/timeUnits.ts'

const ADA_EMAIL = validEmail('ada@example.com')
const NOBODYS_EMAIL = validEmail('nobody@example.com')

function newPassword(rawPassword: string) {
    const password = createNewPassword(rawPassword)
    if (!password.ok) throw new Error(`${rawPassword} should be a new password`)
    return password.value
}

/** Ada asks for a code, then confirms it: the first code the fake generator gives is `000001`, with the token `reset…01`. */
async function confirmAdasReset(testBed: PasswordResetTestBed) {
    await storeAdasAccount(testBed)
    await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })
    await testBed.confirmResetCode({ resetToken: fakeResetToken(1), code: fakeResetCode(1) })
}

describe('requestResetCode', () => {
    it('given a registered email, when a code is asked in Italian, then a reset starts, the code is mailed in Italian and only its signature is kept', async () => {
        const mailer = new RecordingMailer()
        const testBed = createPasswordResetTestBed({ mailer })
        await storeAdasAccount(testBed)

        const outcome = await testBed.requestResetCode({ email: ADA_EMAIL, language: 'it' })

        expect(outcome).toEqual({ ok: true, value: { resetToken: fakeResetToken(1), resendAllowedAt: START + 60 * SECOND } })
        expect(mailer.sentMails).toEqual([{ to: 'ada@example.com', code: fakeResetCode(1), language: 'it' }])
        expect(await testBed.passwordResets.findPasswordResetByTokenHash(testBed.resetTokenHasher.hashResetToken(fakeResetToken(1)))).toEqual(
            expect.objectContaining({ phase: 'requested', accountId: 'account-of-ada', codeHash: `signed(${fakeResetCode(1)})` }),
        )
    })

    it('given an email nobody uses, when a code is asked, then the answer is the same, the same work is done, but no mail leaves', async () => {
        const mailer = new RecordingMailer()
        const unknownEmailBed = createPasswordResetTestBed({ mailer })
        const registeredEmailBed = createPasswordResetTestBed()
        await storeAdasAccount(registeredEmailBed)

        const unknownEmailOutcome = await unknownEmailBed.requestResetCode({ email: NOBODYS_EMAIL, language: 'en' })
        const registeredEmailOutcome = await registeredEmailBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })

        expect(unknownEmailOutcome).toEqual(registeredEmailOutcome)
        expect(mailer.sentMails).toEqual([])
        expect(unknownEmailBed.resetCodeSigner.signedCodeCount).toBe(1)
        expect(await unknownEmailBed.passwordResets.findPasswordResetByEmail(NOBODYS_EMAIL)).toEqual(expect.objectContaining({ accountId: undefined }))
    })

    it('given a mail server that never answers, when a code is asked, then the answer does not wait for the mail', async () => {
        const testBed = createPasswordResetTestBed({ mailer: neverAnsweringMailer })
        await storeAdasAccount(testBed)

        const outcome = await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })

        expect(outcome.ok).toBe(true)
    })

    it('given a code just sent, when another is asked before 60 seconds, then it waits, and no new reset nor mail is made', async () => {
        const mailer = new RecordingMailer()
        const testBed = createPasswordResetTestBed({ mailer })
        await storeAdasAccount(testBed)
        await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })
        testBed.clock.moveTo(START + 30 * SECOND)

        const outcome = await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })

        expect(outcome).toEqual({ ok: false, failure: { code: 'too-many-attempts', retryAllowedAt: START + 60 * SECOND } })
        expect(mailer.sentMails).toHaveLength(1)
        expect(await testBed.passwordResets.findPasswordResetByEmail(ADA_EMAIL)).toEqual(expect.objectContaining({ tokenHash: `sha256(${fakeResetToken(1)})` }))
    })

    it('given a code sent a minute ago, when another is asked, then a new reset replaces the old one, whose cookie no longer finds it', async () => {
        const testBed = createPasswordResetTestBed()
        await storeAdasAccount(testBed)
        await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })
        testBed.clock.moveTo(START + MINUTE)

        const outcome = await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })

        expect(outcome).toEqual({ ok: true, value: { resetToken: fakeResetToken(2), resendAllowedAt: START + MINUTE + 60 * SECOND } })
        expect(await testBed.passwordResets.findPasswordResetByTokenHash(testBed.resetTokenHasher.hashResetToken(fakeResetToken(1)))).toBeUndefined()
    })

    it('given 5 codes asked in the hour for an email nobody uses, when a sixth is asked, then it waits for the end of the hour', async () => {
        const testBed = createPasswordResetTestBed()
        for (let request = 0; request < 5; request += 1) {
            testBed.clock.moveTo(START + request * MINUTE)
            await testBed.requestResetCode({ email: NOBODYS_EMAIL, language: 'en' })
        }
        testBed.clock.moveTo(START + 5 * MINUTE)

        const outcome = await testBed.requestResetCode({ email: NOBODYS_EMAIL, language: 'en' })

        expect(outcome).toEqual({ ok: false, failure: { code: 'too-many-attempts', retryAllowedAt: START + HOUR } })
    })
})

describe('confirmResetCode', () => {
    it('given no reset cookie, when a code is confirmed, then it is refused as invalid, as the contract says', async () => {
        const testBed = createPasswordResetTestBed()

        expect(await testBed.confirmResetCode({ resetToken: undefined, code: fakeResetCode(1) })).toEqual({ ok: false, failure: { code: 'reset-code-invalid' } })
    })

    it('given a cookie of no reset, when a code is confirmed, then it is refused as invalid', async () => {
        const testBed = createPasswordResetTestBed()

        expect(await testBed.confirmResetCode({ resetToken: fakeResetToken(9), code: fakeResetCode(1) })).toEqual({ ok: false, failure: { code: 'reset-code-invalid' } })
    })

    it('given the right code, when it is confirmed, then the reset is confirmed and saved with a proof of 10 minutes', async () => {
        const testBed = createPasswordResetTestBed()
        await storeAdasAccount(testBed)
        await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })
        testBed.clock.moveTo(START + 2 * MINUTE)

        const outcome = await testBed.confirmResetCode({ resetToken: fakeResetToken(1), code: fakeResetCode(1) })

        expect(outcome).toEqual({ ok: true, value: undefined })
        expect(await testBed.passwordResets.findPasswordResetByEmail(ADA_EMAIL)).toEqual(
            expect.objectContaining({ phase: 'confirmed', proofExpiresAt: START + 2 * MINUTE + 10 * MINUTE }),
        )
    })

    it('given a wrong code, when it is confirmed, then it is refused as invalid and the wrong code is counted in the saved reset', async () => {
        const testBed = createPasswordResetTestBed()
        await storeAdasAccount(testBed)
        await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })

        const outcome = await testBed.confirmResetCode({ resetToken: fakeResetToken(1), code: fakeResetCode(2) })

        expect(outcome).toEqual({ ok: false, failure: { code: 'reset-code-invalid' } })
        expect(await testBed.passwordResets.findPasswordResetByEmail(ADA_EMAIL)).toEqual(expect.objectContaining({ wrongCodeCount: 1 }))
    })

    it('given a code that expired, when it is confirmed, then the refusal of the domain reaches the caller as it is', async () => {
        const testBed = createPasswordResetTestBed()
        await storeAdasAccount(testBed)
        await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })
        testBed.clock.moveTo(START + 10 * MINUTE)

        expect(await testBed.confirmResetCode({ resetToken: fakeResetToken(1), code: fakeResetCode(1) })).toEqual({ ok: false, failure: { code: 'reset-code-expired' } })
    })
})

describe('setNewPassword', () => {
    it('given no reset cookie, when a new password is chosen, then the proof is expired', async () => {
        const testBed = createPasswordResetTestBed()

        expect(await testBed.setNewPassword({ resetToken: undefined, password: newPassword('a brand new password') })).toEqual({
            ok: false,
            failure: { code: 'reset-proof-expired' },
        })
    })

    it('given a reset whose code was not confirmed, when a new password is chosen, then the reset is not confirmed', async () => {
        const testBed = createPasswordResetTestBed()
        await storeAdasAccount(testBed)
        await testBed.requestResetCode({ email: ADA_EMAIL, language: 'en' })

        expect(await testBed.setNewPassword({ resetToken: fakeResetToken(1), password: newPassword('a brand new password') })).toEqual({
            ok: false,
            failure: { code: 'reset-not-confirmed' },
        })
    })

    it('given a confirmed reset, when a new password is chosen, then the hash changes, every session of Ada ends, the reset is forgotten and so are her failed log-ins', async () => {
        const testBed = createPasswordResetTestBed()
        await confirmAdasReset(testBed)
        const sessionOf = (owner: string) =>
            openSession({ tokenHash: sessionTokenHashFrom(`hash-of-${owner}`), accountId: accountIdFrom(`account-of-${owner}`), now: instantAt(START) })
        await testBed.sessions.saveSession(sessionOf('ada'))
        await testBed.sessions.saveSession(sessionOf('grace'))
        await testBed.attemptWindows.countAttempt('log-in-by-email:ada@example.com', instantAt(START), { limit: 10, windowLength: durationOfMinutes(15) })

        const outcome = await testBed.setNewPassword({ resetToken: fakeResetToken(1), password: newPassword('a brand new password') })

        expect(outcome).toEqual({ ok: true, value: undefined })
        expect((await testBed.accounts.findAccountByEmail(ADA_EMAIL))?.passwordHash).toBe('hashed(a brand new password)')
        expect(await testBed.sessions.findSessionByTokenHash(sessionTokenHashFrom('hash-of-ada'))).toBeUndefined()
        expect(await testBed.sessions.findSessionByTokenHash(sessionTokenHashFrom('hash-of-grace'))).toBeDefined()
        expect(await testBed.passwordResets.findPasswordResetByEmail(ADA_EMAIL)).toBeUndefined()
        expect(await testBed.attemptWindows.findAttemptWindow('log-in-by-email:ada@example.com')).toBeUndefined()
    })

    it('given a confirmed reset, when a common password is chosen, then it is refused and nothing changes', async () => {
        const testBed = createPasswordResetTestBed()
        await confirmAdasReset(testBed)

        const outcome = await testBed.setNewPassword({ resetToken: fakeResetToken(1), password: newPassword('password123') })

        expect(outcome).toEqual({ ok: false, failure: { code: 'password-too-common' } })
        expect((await testBed.accounts.findAccountByEmail(ADA_EMAIL))?.passwordHash).toBe('hashed(correct horse)')
        expect(await testBed.passwordResets.findPasswordResetByEmail(ADA_EMAIL)).toEqual(expect.objectContaining({ phase: 'confirmed' }))
    })

    it('given sessions that cannot be ended, when a new password is chosen, then it fails and the reset stays, so the person can try again', async () => {
        const failingPublisher = () => ({
            publish: async () => {
                throw new Error('the sessions could not be ended')
            },
        })
        const testBed = createPasswordResetTestBed({ eventPublisher: failingPublisher })
        await confirmAdasReset(testBed)

        await expect(testBed.setNewPassword({ resetToken: fakeResetToken(1), password: newPassword('a brand new password') })).rejects.toThrow('the sessions could not be ended')
        expect(await testBed.passwordResets.findPasswordResetByEmail(ADA_EMAIL)).toEqual(expect.objectContaining({ phase: 'confirmed' }))
    })
})
