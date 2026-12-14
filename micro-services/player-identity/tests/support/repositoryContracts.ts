import { describe, expect, it } from 'vitest'
import { accountIdFrom, passwordHashFrom, registerAccount } from '../../src/domain/account/account.ts'
import type { AccountRepository } from '../../src/domain/account/accountRepository.ts'
import type { AttemptWindowRepository } from '../../src/domain/attempt-limits/attemptWindowRepository.ts'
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
    })
}

/** What every session repository must do. */
export function describeSessionRepositoryContract(adapterName: string, createRepository: () => Promise<SessionRepository>) {
    const sessionOf = (name: string) => openSession({ tokenHash: sessionTokenHashFrom(`hash-of-${name}`), accountId: accountIdFrom('account-of-ada'), now: instantAt(1_000) })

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
