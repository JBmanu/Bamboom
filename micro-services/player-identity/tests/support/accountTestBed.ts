import { createLogIn } from '../../src/application/use-cases/logIn.ts'
import { createRegister } from '../../src/application/use-cases/register.ts'
import { createFetchCurrentPlayer, createLogOut } from '../../src/application/use-cases/sessionUseCases.ts'
import { accountIdFrom, passwordHashFrom, registerAccount } from '../../src/domain/account/account.ts'
import type { AccountRepository } from '../../src/domain/account/accountRepository.ts'
import { instantAt } from '../../src/domain/shared/time.ts'
import { validEmail, validUsername } from './accountValues.ts'
import { CountingIdentifierGenerator, CountingSecretGenerator, FakeClock, FakePasswordHasher, fakeSessionTokenHasher } from './fakeTechnicalPorts.ts'
import { InMemoryAccountRepository, InMemoryAttemptWindowRepository, InMemorySessionRepository } from './inMemoryRepositories.ts'

export const DECOY_PASSWORD_HASH = passwordHashFrom('decoy-hash')
export const START = 1_000_000

/** The four use cases on in-memory repositories and fake ports, with the fakes kept at hand to set up and to look into. */
export function createAccountTestBed() {
    const ports = {
        accounts: new InMemoryAccountRepository(),
        sessions: new InMemorySessionRepository(),
        attemptWindows: new InMemoryAttemptWindowRepository(),
        clock: new FakeClock(START),
        identifierGenerator: new CountingIdentifierGenerator(),
        secretGenerator: new CountingSecretGenerator(),
        passwordHasher: new FakePasswordHasher(),
        sessionTokenHasher: fakeSessionTokenHasher,
        decoyPasswordHash: DECOY_PASSWORD_HASH,
    }
    return {
        ...ports,
        register: createRegister(ports),
        logIn: createLogIn(ports),
        fetchCurrentPlayer: createFetchCurrentPlayer(ports),
        logOut: createLogOut(ports),
    }
}

/** Ada's account, stored directly: the tests of logging in do not depend on registering. Her password is `correct horse`. */
export async function storeAdasAccount(testBed: Readonly<{ accounts: AccountRepository }>) {
    const account = registerAccount({
        id: accountIdFrom('account-of-ada'),
        email: validEmail('ada@example.com'),
        username: validUsername('Ada_99'),
        passwordHash: passwordHashFrom('hashed(correct horse)'),
        now: instantAt(START),
    })
    await testBed.accounts.saveNewAccount(account)
    return account
}
