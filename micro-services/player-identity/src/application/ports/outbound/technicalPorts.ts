import type { AccountId, PasswordHash } from '../../../domain/account/account.ts'
import type { NewPassword } from '../../../domain/account/newPassword.ts'
import type { TypedPassword } from '../../../domain/account/typedPassword.ts'
import type { SessionToken, SessionTokenHash } from '../../../domain/session/sessionToken.ts'
import type { Instant } from '../../../domain/shared/time.ts'

/** The time of the service. A port, so the tests fix it and never wait. */
export type Clock = Readonly<{ now: () => Instant }>

/** New identities, unique without asking the database. */
export type IdentifierGenerator = Readonly<{ generateAccountId: () => AccountId }>

/** Slow on purpose: a stolen database must cost an attacker a long time for each password tried. */
export type PasswordHasher = Readonly<{
    hashPassword: (password: NewPassword) => Promise<PasswordHash>
    /** `false` for a wrong password; the comparison takes the same time whatever the password. */
    verifyPassword: (password: TypedPassword, passwordHash: PasswordHash) => Promise<boolean>
}>

/** Secrets no one can guess: they need a cryptographic source of randomness, outside the application. */
export type SecretGenerator = Readonly<{ generateSessionToken: () => SessionToken }>
/** The hash under which a session is stored and found again: the use cases cannot import `node:crypto`. */
export type SessionTokenHasher = Readonly<{ hashSessionToken: (token: SessionToken) => SessionTokenHash }>
