import { describe, expect, it } from 'vitest'
import { sha256SessionTokenHasher } from '../../../../src/adapters/outbound/crypto/sha256SessionTokenHasher.ts'
import { readSessionToken, type SessionToken } from '../../../../src/domain/session/sessionToken.ts'

function sessionTokenOf(rawToken: string): SessionToken {
    const token = readSessionToken(rawToken)
    if (!token.ok) throw new Error(`${rawToken} should be a session token`)
    return token.value
}

const TOKEN = sessionTokenOf('Q2xhdWRlLXdhcy1oZXJlLWJ1dC1vbmx5LWluLXRlc3Q')
/** Computed outside the service (Python `hashlib.sha256`), so the test does not trust the code it checks. */
const SHA_256_OF_TOKEN = '8de283f5f81d1f5ac19bcaaf2606c57fb9f72ab8486ee1af468cff720c40f04a'

describe('the SHA-256 session token hasher', () => {
    it('given a token, when it is hashed, then the hash is its SHA-256 in hexadecimal', () => {
        expect(sha256SessionTokenHasher.hashSessionToken(TOKEN)).toBe(SHA_256_OF_TOKEN)
    })

    it('given the same token twice, when it is hashed, then the hash is the same, so the session is found again', () => {
        expect(sha256SessionTokenHasher.hashSessionToken(TOKEN)).toBe(sha256SessionTokenHasher.hashSessionToken(TOKEN))
    })
})
