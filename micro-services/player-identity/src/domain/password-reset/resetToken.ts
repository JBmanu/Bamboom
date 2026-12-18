import type { Branded } from '../shared/branded.ts'
import { type InternalFailure, internalFailures } from '../shared/errors/failures.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { RANDOM_TOKEN_SHAPE } from '../shared/validation/textShapes.ts'

/** The secret in the reset cookie: 32 random bytes in base64url. Only its hash is stored. */
export type ResetToken = Branded<string, 'ResetToken'>
/** The SHA-256 of a reset token: the reset is found by it, the token itself is never kept. */
export type ResetTokenHash = Branded<string, 'ResetTokenHash'>
/** Not a code of the contract: a cookie that is not a token is answered as no reset at all. */
export type MalformedResetToken = InternalFailure<'malformedResetToken'>

/** Checks the shape before any hash or query: a cookie of any other form never reaches the database. */
export function readResetToken(rawToken: string): Result<ResetToken, MalformedResetToken> {
    if (!RANDOM_TOKEN_SHAPE.test(rawToken)) return fail(internalFailures.malformedResetToken)
    return succeed(rawToken as ResetToken)
}

/** Trusted: only the token hasher and the database give token hashes. */
export function resetTokenHashFrom(encodedHash: string): ResetTokenHash {
    return encodedHash as ResetTokenHash
}
