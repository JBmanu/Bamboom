import type { PasswordHash } from '../../domain/account/account.ts'
import type { AccountRepository } from '../../domain/account/accountRepository.ts'
import type { EmailAddress } from '../../domain/account/emailAddress.ts'
import { checkAttemptAllowed, LOG_IN_BY_EMAIL } from '../../domain/attempt-limits/attemptWindow.ts'
import type { AttemptWindowRepository } from '../../domain/attempt-limits/attemptWindowRepository.ts'
import { failures } from '../../domain/shared/errors/failures.ts'
import { fail, succeed } from '../../domain/shared/errors/result.ts'
import type { LogIn } from '../ports/inbound/accountUseCases.ts'
import type { Clock, PasswordHasher } from '../ports/outbound/technicalPorts.ts'
import { type SessionStartDependencies, startSession } from './startSession.ts'

export type LogInDependencies = SessionStartDependencies &
    Readonly<{
        accounts: AccountRepository
        attemptWindows: AttemptWindowRepository
        clock: Clock
        passwordHasher: PasswordHasher
        /** A real hash of no one's password, made at start-up: an unknown email costs the same time as a wrong password. */
        decoyPasswordHash: PasswordHash
    }>

/** The key of the failed log-ins of one email. The prefix leaves room for other keys, such as the IP of F23. */
export function logInAttemptKeyOf(email: EmailAddress): string {
    return `log-in-by-email:${email}`
}

/**
 * A blocked email waits, even with the right password. Every failure counts, unknown emails too, so the answer
 * never tells whether an account exists; a success forgets the failures of that email.
 */
export function createLogIn({ accounts, attemptWindows, clock, passwordHasher, decoyPasswordHash, ...sessionStart }: LogInDependencies): LogIn {
    return async ({ email, password }) => {
        const now = clock.now()
        const attemptKey = logInAttemptKeyOf(email)
        const allowedAttempt = checkAttemptAllowed(await attemptWindows.findAttemptWindow(attemptKey), now, LOG_IN_BY_EMAIL)
        if (!allowedAttempt.ok) return fail(allowedAttempt.failure)

        const account = await accounts.findAccountByEmail(email)
        const passwordMatches = await passwordHasher.verifyPassword(password, account?.passwordHash ?? decoyPasswordHash)
        if (account === undefined || !passwordMatches) {
            await attemptWindows.countAttempt(attemptKey, now, LOG_IN_BY_EMAIL)
            return fail(failures.invalidCredentials)
        }

        await attemptWindows.clearAttemptWindow(attemptKey)
        return succeed(await startSession(sessionStart, account, now))
    }
}
