import type { Account, AccountId } from '../../src/domain/account/account.ts'
import type { AccountAlreadyExists, AccountRepository } from '../../src/domain/account/accountRepository.ts'
import type { EmailAddress } from '../../src/domain/account/emailAddress.ts'
import { usernameKeyOf } from '../../src/domain/account/username.ts'
import { type AttemptRule, type AttemptWindow, countAttempt } from '../../src/domain/attempt-limits/attemptWindow.ts'
import type { AttemptWindowRepository } from '../../src/domain/attempt-limits/attemptWindowRepository.ts'
import type { Session } from '../../src/domain/session/session.ts'
import type { SessionRepository } from '../../src/domain/session/sessionRepository.ts'
import type { SessionTokenHash } from '../../src/domain/session/sessionToken.ts'
import { failures } from '../../src/domain/shared/errors/failures.ts'
import { fail, type Result, succeed } from '../../src/domain/shared/errors/result.ts'
import type { Instant } from '../../src/domain/shared/time.ts'

/** Accounts in a `Map`, for the tests of the use cases: the shared repository suite keeps it as strict as MongoDB. */
export class InMemoryAccountRepository implements AccountRepository {
    readonly #accountsById = new Map<AccountId, Account>()

    async saveNewAccount(account: Account): Promise<Result<void, AccountAlreadyExists>> {
        const savedAccounts = [...this.#accountsById.values()]
        if (savedAccounts.some((savedAccount) => savedAccount.email === account.email)) return fail(failures.emailAlreadyRegistered)
        if (savedAccounts.some((savedAccount) => usernameKeyOf(savedAccount.username) === usernameKeyOf(account.username))) {
            return fail(failures.usernameAlreadyTaken)
        }
        this.#accountsById.set(account.id, account)
        return succeed(undefined)
    }

    async findAccountByEmail(email: EmailAddress): Promise<Account | undefined> {
        return [...this.#accountsById.values()].find((account) => account.email === email)
    }

    async findAccountById(id: AccountId): Promise<Account | undefined> {
        return this.#accountsById.get(id)
    }
}

export class InMemorySessionRepository implements SessionRepository {
    readonly #sessionsByTokenHash = new Map<SessionTokenHash, Session>()

    async saveSession(session: Session): Promise<void> {
        this.#sessionsByTokenHash.set(session.tokenHash, session)
    }

    async findSessionByTokenHash(tokenHash: SessionTokenHash): Promise<Session | undefined> {
        return this.#sessionsByTokenHash.get(tokenHash)
    }

    async deleteSession(tokenHash: SessionTokenHash): Promise<void> {
        this.#sessionsByTokenHash.delete(tokenHash)
    }
}

/** Counts with the rule of the domain itself; MongoDB repeats it in one atomic update, and the shared suite compares them. */
export class InMemoryAttemptWindowRepository implements AttemptWindowRepository {
    readonly #windowsByKey = new Map<string, AttemptWindow>()

    async countAttempt(key: string, now: Instant, rule: AttemptRule): Promise<AttemptWindow> {
        const window = countAttempt(this.#windowsByKey.get(key), now, rule)
        this.#windowsByKey.set(key, window)
        return window
    }

    async findAttemptWindow(key: string): Promise<AttemptWindow | undefined> {
        return this.#windowsByKey.get(key)
    }

    async clearAttemptWindow(key: string): Promise<void> {
        this.#windowsByKey.delete(key)
    }
}
