import type { Clock, IdentifierGenerator, PasswordHasher, SecretGenerator, SessionTokenHasher } from '../../src/application/ports/outbound/technicalPorts.ts'
import { accountIdFrom, type PasswordHash, passwordHashFrom } from '../../src/domain/account/account.ts'
import { readSessionToken, type SessionToken, sessionTokenHashFrom } from '../../src/domain/session/sessionToken.ts'
import { type Instant, instantAt } from '../../src/domain/shared/time.ts'

/** A clock that stands still until the test moves it: no test ever waits. */
export class FakeClock implements Clock {
    #now: Instant

    constructor(start: number) {
        this.#now = instantAt(start)
    }

    now(): Instant {
        return this.#now
    }

    moveTo(milliseconds: number) {
        this.#now = instantAt(milliseconds)
    }
}

/** `account-1`, `account-2`…: predictable, so a test can name the account it expects. */
export class CountingIdentifierGenerator implements IdentifierGenerator {
    #generated = 0

    generateAccountId() {
        this.#generated += 1
        return accountIdFrom(`account-${this.#generated}`)
    }
}

/** The token the fake generator gives the `count`-th time: of the real shape (43 base64url characters), `token…01`, `token…02`… */
export function fakeSessionToken(count: number): SessionToken {
    const token = readSessionToken(`token${String(count).padStart(38, '0')}`)
    if (!token.ok) throw new Error('the fake tokens must have the real shape')
    return token.value
}

export class CountingSecretGenerator implements SecretGenerator {
    #generated = 0

    generateSessionToken(): SessionToken {
        this.#generated += 1
        return fakeSessionToken(this.#generated)
    }
}

/** Visible and instant, unlike Argon2id: the hash of `secret` is `hashed(secret)`. Remembers every hash it was asked to check. */
export class FakePasswordHasher implements PasswordHasher {
    readonly checkedHashes: PasswordHash[] = []

    async hashPassword(password: string): Promise<PasswordHash> {
        return passwordHashFrom(`hashed(${password})`)
    }

    async verifyPassword(password: string, passwordHash: PasswordHash): Promise<boolean> {
        this.checkedHashes.push(passwordHash)
        return passwordHash === `hashed(${password})`
    }
}

export const fakeSessionTokenHasher: SessionTokenHasher = {
    hashSessionToken: (token) => sessionTokenHashFrom(`sha256(${token})`),
}
