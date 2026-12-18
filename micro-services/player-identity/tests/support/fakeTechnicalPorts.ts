import type { Mailer, ResetCodeMail } from '../../src/application/ports/outbound/mailer.ts'
import type {
    Clock,
    IdentifierGenerator,
    PasswordHasher,
    ResetCodeSigner,
    ResetTokenHasher,
    SecretGenerator,
    SessionTokenHasher,
} from '../../src/application/ports/outbound/technicalPorts.ts'
import { accountIdFrom, type PasswordHash, passwordHashFrom } from '../../src/domain/account/account.ts'
import { type ResetCode, readResetCode, resetCodeHashFrom } from '../../src/domain/password-reset/resetCode.ts'
import { type ResetToken, readResetToken, resetTokenHashFrom } from '../../src/domain/password-reset/resetToken.ts'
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

/** The reset token the fake generator gives the `count`-th time, of the real shape: `reset…01`, `reset…02`… */
export function fakeResetToken(count: number): ResetToken {
    const token = readResetToken(`reset${String(count).padStart(38, '0')}`)
    if (!token.ok) throw new Error('the fake reset tokens must have the real shape')
    return token.value
}

/** The reset code the fake generator gives the `count`-th time: `000001`, `000002`… */
export function fakeResetCode(count: number): ResetCode {
    const code = readResetCode(String(count).padStart(6, '0'))
    if (!code.ok) throw new Error('the fake reset codes must have the real shape')
    return code.value
}

/** Each kind of secret counts on its own, so a test can name the secret it expects. */
export class CountingSecretGenerator implements SecretGenerator {
    #sessionTokens = 0
    #resetTokens = 0
    #resetCodes = 0

    generateSessionToken(): SessionToken {
        this.#sessionTokens += 1
        return fakeSessionToken(this.#sessionTokens)
    }

    generateResetToken(): ResetToken {
        this.#resetTokens += 1
        return fakeResetToken(this.#resetTokens)
    }

    generateResetCode(): ResetCode {
        this.#resetCodes += 1
        return fakeResetCode(this.#resetCodes)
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

export const fakeResetTokenHasher: ResetTokenHasher = {
    hashResetToken: (token) => resetTokenHashFrom(`sha256(${token})`),
}

/** Visible, unlike an HMAC: the signature of `123456` is `signed(123456)`. Counts the codes it signs, so a test sees the work done. */
export class FakeResetCodeSigner implements ResetCodeSigner {
    signedCodeCount = 0

    signResetCode(code: ResetCode) {
        this.signedCodeCount += 1
        return resetCodeHashFrom(`signed(${code})`)
    }

    resetCodeMatches(code: ResetCode, codeHash: string) {
        return codeHash === `signed(${code})`
    }
}

/** Keeps every mail instead of sending it: a test reads what would have left. */
export class RecordingMailer implements Mailer {
    readonly sentMails: ResetCodeMail[] = []

    async sendResetCode(mail: ResetCodeMail): Promise<void> {
        this.sentMails.push(mail)
    }
}

/** A mail server that never answers: a use case that waited for it would never answer either. */
export const neverAnsweringMailer: Mailer = { sendResetCode: () => new Promise<void>(() => {}) }
