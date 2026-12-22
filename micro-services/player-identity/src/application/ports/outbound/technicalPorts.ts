import type { AccountId, PasswordHash } from '../../../domain/account/account.ts'
import type { NewPassword } from '../../../domain/account/newPassword.ts'
import type { TypedPassword } from '../../../domain/account/typedPassword.ts'
import type { ResetCode, ResetCodeHash } from '../../../domain/password-reset/resetCode.ts'
import type { ResetToken, ResetTokenHash } from '../../../domain/password-reset/resetToken.ts'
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
export type SecretGenerator = Readonly<{
    generateSessionToken: () => SessionToken
    generateResetToken: () => ResetToken
    generateResetCode: () => ResetCode
}>
/** The hash under which a session is stored and found again: the use cases cannot import `node:crypto`. */
export type SessionTokenHasher = Readonly<{ hashSessionToken: (token: SessionToken) => SessionTokenHash }>
/** The hash under which a reset is found again from its cookie. */
export type ResetTokenHasher = Readonly<{ hashResetToken: (token: ResetToken) => ResetTokenHash }>

/** Keeps a reset code as a signature with a secret of the service: a stolen database does not give the codes (D7). */
export type ResetCodeSigner = Readonly<{
    signResetCode: (code: ResetCode) => ResetCodeHash
    /** `true` when the typed code is the one signed; the comparison takes the same time whatever the code. */
    resetCodeMatches: (code: ResetCode, codeHash: ResetCodeHash) => boolean
}>
