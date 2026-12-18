import { describe, expect, it } from 'vitest'
import { accountIdFrom, passwordHashFrom, registerAccount } from '../../src/domain/account/account.ts'
import type { AccountRepository } from '../../src/domain/account/accountRepository.ts'
import type { AttemptWindowRepository } from '../../src/domain/attempt-limits/attemptWindowRepository.ts'
import { type ConfirmedPasswordReset, startPasswordReset } from '../../src/domain/password-reset/passwordReset.ts'
import type { PasswordResetRepository } from '../../src/domain/password-reset/passwordResetRepository.ts'
import { resetCodeHashFrom } from '../../src/domain/password-reset/resetCode.ts'
import { resetTokenHashFrom } from '../../src/domain/password-reset/resetToken.ts'
import { openSession } from '../../src/domain/session/session.ts'
import type { SessionRepository } from '../../src/domain/session/sessionRepository.ts'
import { sessionTokenHashFrom } from '../../src/domain/session/sessionToken.ts'
import { durationOfMinutes, instantAt } from '../../src/domain/shared/time.ts'
import { validEmail, validUsername } from './accountValues.ts'

const FIFTEEN_MINUTES_IN_MILLISECONDS = 15 * 60 * 1000

/** An account with values of its own, so two accounts of one test never collide by accident. */
function accountOf(name: string, email = `${name}@example.com`) {
    return registerAccount({
        id: accountIdFrom(`account-of-${name}`),
        email: validEmail(email),
        username: validUsername(name),
        passwordHash: passwordHashFrom(`hash-of-${name}`),
        now: instantAt(1_000),
    })
}

/** What every account repository must do, in memory or in MongoDB. `createRepository` gives an empty one. */
export function describeAccountRepositoryContract(adapterName: string, createRepository: () => Promise<AccountRepository>) {
    describe(`AccountRepository contract: ${adapterName}`, () => {
        it('given a new account, when it is saved, then it is found again by its email and by its id', async () => {
            const repository = await createRepository()
            const ada = accountOf('ada')

            expect(await repository.saveNewAccount(ada)).toEqual({ ok: true, value: undefined })
            expect(await repository.findAccountByEmail(ada.email)).toEqual(ada)
            expect(await repository.findAccountById(ada.id)).toEqual(ada)
        })

        it('given no account with an email or an id, when it is looked for, then nothing is found', async () => {
            const repository = await createRepository()

            expect(await repository.findAccountByEmail(validEmail('nobody@example.com'))).toBeUndefined()
            expect(await repository.findAccountById(accountIdFrom('no-such-account'))).toBeUndefined()
        })

        it('given an account, when another one is saved with the same email, then it is refused and the first one stays', async () => {
            const repository = await createRepository()
            const ada = accountOf('ada')
            await repository.saveNewAccount(ada)

            const sameEmail = await repository.saveNewAccount(accountOf('grace', 'ada@example.com'))

            expect(sameEmail).toEqual({ ok: false, failure: { code: 'email-already-registered' } })
            expect(await repository.findAccountByEmail(ada.email)).toEqual(ada)
            expect(await repository.findAccountById(accountIdFrom('account-of-grace'))).toBeUndefined()
        })

        it('given an account, when another one is saved with the same nickname in other letter case, then it is refused', async () => {
            const repository = await createRepository()
            await repository.saveNewAccount(accountOf('ada_99'))

            const sameNickname = await repository.saveNewAccount({ ...accountOf('grace'), username: validUsername('ADA_99') })

            expect(sameNickname).toEqual({ ok: false, failure: { code: 'username-already-taken' } })
            expect(await repository.findAccountById(accountIdFrom('account-of-grace'))).toBeUndefined()
        })

        it('given two accounts with their own email and nickname, when each is looked for, then each is found, not the other', async () => {
            const repository = await createRepository()
            const ada = accountOf('ada')
            const grace = accountOf('grace')
            await repository.saveNewAccount(ada)

            expect(await repository.saveNewAccount(grace)).toEqual({ ok: true, value: undefined })
            expect(await repository.findAccountByEmail(grace.email)).toEqual(grace)
            expect(await repository.findAccountById(grace.id)).toEqual(grace)
            expect(await repository.findAccountByEmail(ada.email)).toEqual(ada)
        })

        it('given a saved account, when it is saved again with a new password hash, then it is found with the new hash, by email and by id', async () => {
            const repository = await createRepository()
            const ada = accountOf('ada')
            await repository.saveNewAccount(ada)
            const adaWithNewPassword = { ...ada, passwordHash: passwordHashFrom('hash-of-the-new-password') }

            await repository.saveChangedAccount(adaWithNewPassword)

            expect(await repository.findAccountById(ada.id)).toEqual(adaWithNewPassword)
            expect(await repository.findAccountByEmail(ada.email)).toEqual(adaWithNewPassword)
        })

        it('given two accounts, when one is changed, then the other stays as it was', async () => {
            const repository = await createRepository()
            const ada = accountOf('ada')
            const grace = accountOf('grace')
            await repository.saveNewAccount(ada)
            await repository.saveNewAccount(grace)

            await repository.saveChangedAccount({ ...ada, passwordHash: passwordHashFrom('hash-of-the-new-password') })

            expect(await repository.findAccountById(grace.id)).toEqual(grace)
        })

        it('given no account with an id, when an account with that id is saved as changed, then it fails: nothing is created by mistake', async () => {
            const repository = await createRepository()

            await expect(repository.saveChangedAccount(accountOf('ada'))).rejects.toThrow()
            expect(await repository.findAccountById(accountIdFrom('account-of-ada'))).toBeUndefined()
        })
    })
}

/** What every session repository must do. */
export function describeSessionRepositoryContract(adapterName: string, createRepository: () => Promise<SessionRepository>) {
    const sessionOf = (name: string, owner = 'ada') =>
        openSession({ tokenHash: sessionTokenHashFrom(`hash-of-${name}`), accountId: accountIdFrom(`account-of-${owner}`), now: instantAt(1_000) })

    describe(`SessionRepository contract: ${adapterName}`, () => {
        it('given a saved session, when it is looked for by the hash of its token, then it is found as it was saved', async () => {
            const repository = await createRepository()
            const laptopSession = sessionOf('laptop')
            await repository.saveSession(laptopSession)

            expect(await repository.findSessionByTokenHash(laptopSession.tokenHash)).toEqual(laptopSession)
        })

        it('given no session with a hash, when it is looked for, then nothing is found', async () => {
            const repository = await createRepository()

            expect(await repository.findSessionByTokenHash(sessionTokenHashFrom('hash-of-nothing'))).toBeUndefined()
        })

        it('given two sessions of one account, when one is deleted, then only that one is gone', async () => {
            const repository = await createRepository()
            const laptopSession = sessionOf('laptop')
            const phoneSession = sessionOf('phone')
            await repository.saveSession(laptopSession)
            await repository.saveSession(phoneSession)

            await repository.deleteSession(laptopSession.tokenHash)

            expect(await repository.findSessionByTokenHash(laptopSession.tokenHash)).toBeUndefined()
            expect(await repository.findSessionByTokenHash(phoneSession.tokenHash)).toEqual(phoneSession)
        })

        it('given no session with a hash, when it is deleted, then nothing fails', async () => {
            const repository = await createRepository()

            await expect(repository.deleteSession(sessionTokenHashFrom('hash-of-nothing'))).resolves.toBeUndefined()
        })

        it('given sessions of two accounts, when the sessions of one account are deleted, then all of them are gone and the others stay', async () => {
            const repository = await createRepository()
            const graceSession = sessionOf('grace-phone', 'grace')
            await repository.saveSession(sessionOf('laptop'))
            await repository.saveSession(sessionOf('phone'))
            await repository.saveSession(graceSession)

            await repository.deleteSessionsOfAccount(accountIdFrom('account-of-ada'))

            expect(await repository.findSessionByTokenHash(sessionTokenHashFrom('hash-of-laptop'))).toBeUndefined()
            expect(await repository.findSessionByTokenHash(sessionTokenHashFrom('hash-of-phone'))).toBeUndefined()
            expect(await repository.findSessionByTokenHash(graceSession.tokenHash)).toEqual(graceSession)
        })

        it('given an account without sessions, when its sessions are deleted, then nothing fails', async () => {
            const repository = await createRepository()

            await expect(repository.deleteSessionsOfAccount(accountIdFrom('account-of-nobody'))).resolves.toBeUndefined()
        })
    })
}

/** What every attempt window repository must do: count by the rule of `countAttempt`, atomically. */
export function describeAttemptWindowRepositoryContract(adapterName: string, createRepository: () => Promise<AttemptWindowRepository>) {
    const rule = { limit: 10, windowLength: durationOfMinutes(15) }

    describe(`AttemptWindowRepository contract: ${adapterName}`, () => {
        it('given no attempt for a key, when one is counted, then a window opens that ends one window length later', async () => {
            const repository = await createRepository()

            const window = await repository.countAttempt('log-in:ada@example.com', instantAt(1_000), rule)

            expect(window).toEqual({ attempts: 1, endsAt: instantAt(1_000 + FIFTEEN_MINUTES_IN_MILLISECONDS) })
            expect(await repository.findAttemptWindow('log-in:ada@example.com')).toEqual(window)
        })

        it('given an open window, when more attempts are counted, then the count grows and the end stays', async () => {
            const repository = await createRepository()
            await repository.countAttempt('log-in:ada@example.com', instantAt(1_000), rule)

            await repository.countAttempt('log-in:ada@example.com', instantAt(2_000), rule)
            const window = await repository.countAttempt('log-in:ada@example.com', instantAt(3_000), rule)

            expect(window).toEqual({ attempts: 3, endsAt: instantAt(1_000 + FIFTEEN_MINUTES_IN_MILLISECONDS) })
        })

        it('given a window that ended, at the very moment it ends, when an attempt is counted, then a new window opens', async () => {
            const repository = await createRepository()
            const firstWindow = await repository.countAttempt('log-in:ada@example.com', instantAt(1_000), rule)

            const newWindow = await repository.countAttempt('log-in:ada@example.com', firstWindow.endsAt, rule)

            expect(newWindow).toEqual({ attempts: 1, endsAt: instantAt(firstWindow.endsAt + FIFTEEN_MINUTES_IN_MILLISECONDS) })
        })

        it('given twenty attempts at the same moment, when they are counted together, then none is lost', async () => {
            const repository = await createRepository()

            await Promise.all(Array.from({ length: 20 }, () => repository.countAttempt('log-in:ada@example.com', instantAt(1_000), rule)))

            expect(await repository.findAttemptWindow('log-in:ada@example.com')).toEqual({
                attempts: 20,
                endsAt: instantAt(1_000 + FIFTEEN_MINUTES_IN_MILLISECONDS),
            })
        })

        it('given two keys, when attempts are counted for one, then the other is untouched', async () => {
            const repository = await createRepository()

            await repository.countAttempt('log-in:ada@example.com', instantAt(1_000), rule)

            expect(await repository.findAttemptWindow('log-in:grace@example.com')).toBeUndefined()
        })

        it('given a window, when it is cleared, then the key starts again from nothing', async () => {
            const repository = await createRepository()
            await repository.countAttempt('log-in:ada@example.com', instantAt(1_000), rule)

            await repository.clearAttemptWindow('log-in:ada@example.com')

            expect(await repository.findAttemptWindow('log-in:ada@example.com')).toBeUndefined()
        })
    })
}

/** A reset of `name`, requested at `requestedAt`; `accountId` undefined for an email nobody uses. */
function passwordResetOf(name: string, { requestedAt = 1_000, hasAccount = true } = {}) {
    return startPasswordReset({
        email: validEmail(`${name}@example.com`),
        accountId: hasAccount ? accountIdFrom(`account-of-${name}`) : undefined,
        tokenHash: resetTokenHashFrom(`token-hash-of-${name}-${requestedAt}`),
        codeHash: resetCodeHashFrom(`code-hash-of-${name}-${requestedAt}`),
        now: instantAt(requestedAt),
    })
}

/** What every password reset repository must do: one reset for each email, found by email and by token hash. */
export function describePasswordResetRepositoryContract(adapterName: string, createRepository: () => Promise<PasswordResetRepository>) {
    describe(`PasswordResetRepository contract: ${adapterName}`, () => {
        it('given a saved reset, when it is looked for by its email and by the hash of its token, then it is found as it was saved', async () => {
            const repository = await createRepository()
            const adaReset = passwordResetOf('ada')

            await repository.savePasswordReset(adaReset)

            expect(await repository.findPasswordResetByEmail(adaReset.email)).toEqual(adaReset)
            expect(await repository.findPasswordResetByTokenHash(adaReset.tokenHash)).toEqual(adaReset)
        })

        it('given a reset of an email nobody uses, when it is saved and found again, then it still has no account', async () => {
            const repository = await createRepository()
            const unknownReset = passwordResetOf('nobody', { hasAccount: false })

            await repository.savePasswordReset(unknownReset)

            expect(await repository.findPasswordResetByTokenHash(unknownReset.tokenHash)).toEqual(unknownReset)
        })

        it('given a confirmed reset, when it is saved and found again, then it keeps its phase, its account and its proof', async () => {
            const repository = await createRepository()
            const requestedReset = passwordResetOf('ada')
            const confirmedReset: ConfirmedPasswordReset = {
                phase: 'confirmed',
                email: requestedReset.email,
                accountId: accountIdFrom('account-of-ada'),
                tokenHash: requestedReset.tokenHash,
                requestedAt: requestedReset.requestedAt,
                proofExpiresAt: instantAt(2_000),
                keptUntil: instantAt(3_000),
            }

            await repository.savePasswordReset(confirmedReset)

            expect(await repository.findPasswordResetByEmail(confirmedReset.email)).toEqual(confirmedReset)
        })

        it('given a reset of an email, when a new one is saved for the same email, then only the new one is found', async () => {
            const repository = await createRepository()
            const firstReset = passwordResetOf('ada', { requestedAt: 1_000 })
            const secondReset = passwordResetOf('ada', { requestedAt: 70_000 })
            await repository.savePasswordReset(firstReset)

            await repository.savePasswordReset(secondReset)

            expect(await repository.findPasswordResetByEmail(secondReset.email)).toEqual(secondReset)
            expect(await repository.findPasswordResetByTokenHash(firstReset.tokenHash)).toBeUndefined()
        })

        it('given no reset for an email or a token hash, when it is looked for, then nothing is found', async () => {
            const repository = await createRepository()

            expect(await repository.findPasswordResetByEmail(validEmail('nobody@example.com'))).toBeUndefined()
            expect(await repository.findPasswordResetByTokenHash(resetTokenHashFrom('token-hash-of-nothing'))).toBeUndefined()
        })

        it('given resets of two emails, when one is deleted, then only that one is gone', async () => {
            const repository = await createRepository()
            const adaReset = passwordResetOf('ada')
            const graceReset = passwordResetOf('grace')
            await repository.savePasswordReset(adaReset)
            await repository.savePasswordReset(graceReset)

            await repository.deletePasswordReset(adaReset.email)

            expect(await repository.findPasswordResetByEmail(adaReset.email)).toBeUndefined()
            expect(await repository.findPasswordResetByEmail(graceReset.email)).toEqual(graceReset)
        })
    })
}
