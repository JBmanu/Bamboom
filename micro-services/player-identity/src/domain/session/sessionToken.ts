import type { Branded } from '../shared/branded.ts'
import { fail, type Result, succeed } from '../shared/result.ts'

/** The secret in the session cookie: 32 random bytes in base64url. Only its hash is stored. */
export type SessionToken = Branded<string, 'SessionToken'>
/** The SHA-256 of a session token: a stolen database gives no session. */
export type SessionTokenHash = Branded<string, 'SessionTokenHash'>

/** 32 bytes in base64url without padding are exactly 43 characters. */
const SESSION_TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/

/** Not a code of the contract: a cookie that is not a token is answered as no session at all. */
export const malformedSessionToken = 'malformed-session-token'
export type MalformedSessionToken = typeof malformedSessionToken

/** Checks the shape before any hash or query: a cookie of any other form never reaches the database. */
export function readSessionToken(rawToken: string): Result<SessionToken, MalformedSessionToken> {
    if (!SESSION_TOKEN_SHAPE.test(rawToken)) return fail(malformedSessionToken)
    return succeed(rawToken as SessionToken)
}

/** Trusted: only the token hasher and the database give token hashes. */
export function sessionTokenHashFrom(encodedHash: string): SessionTokenHash {
    return encodedHash as SessionTokenHash
}
