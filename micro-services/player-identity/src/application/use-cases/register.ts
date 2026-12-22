import { registerAccount } from '../../domain/account/account.ts'
import type { AccountRepository } from '../../domain/account/accountRepository.ts'
import { checkPasswordAcceptable } from '../../domain/account/passwordPolicy.ts'
import { fail, succeed } from '../../domain/shared/errors/result.ts'
import type { Register } from '../ports/inbound/accountUseCases.ts'
import type { Clock, IdentifierGenerator, PasswordHasher } from '../ports/outbound/technicalPorts.ts'
import { type SessionStartDependencies, startSession } from './startSession.ts'

export type RegisterDependencies = SessionStartDependencies &
    Readonly<{
        accounts: AccountRepository
        clock: Clock
        identifierGenerator: IdentifierGenerator
        passwordHasher: PasswordHasher
    }>

/**
 * The password is checked before anything is stored, and a duplicate is found by saving, not by looking first:
 * two registrations at the same moment with one email must not both succeed.
 */
export function createRegister({ accounts, clock, identifierGenerator, passwordHasher, ...sessionStart }: RegisterDependencies): Register {
    return async ({ email, username, password }) => {
        const acceptablePassword = checkPasswordAcceptable(password, { username, email })
        if (!acceptablePassword.ok) return fail(acceptablePassword.failure)

        const now = clock.now()
        const account = registerAccount({
            id: identifierGenerator.generateAccountId(),
            email,
            username,
            passwordHash: await passwordHasher.hashPassword(acceptablePassword.value),
            now,
        })
        const saving = await accounts.saveNewAccount(account)
        if (!saving.ok) return fail(saving.failure)

        return succeed(await startSession(sessionStart, account, now))
    }
}
