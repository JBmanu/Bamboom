import { describe, expect, expectTypeOf, it } from 'vitest'
import { readSessionToken, type SessionToken, type SessionTokenHash } from '../../../src/domain/session/sessionToken.ts'
import { fail, succeed } from '../../../src/domain/shared/errors/result.ts'

/** 32 random bytes in base64url, without padding: what the service puts in the cookie. */
const WELL_FORMED_TOKEN = 'Q2xhdWRlLXdhcy1oZXJlLWJ1dC1vbmx5LWluLXRlc3Q'

describe('SessionToken', () => {
    it('given 43 base64url characters, when a token is read from a cookie, then it is a session token', () => {
        expect(readSessionToken(WELL_FORMED_TOKEN)).toEqual(succeed(WELL_FORMED_TOKEN))
    })

    it.each([
        ['empty', ''],
        ['one character short', WELL_FORMED_TOKEN.slice(1)],
        ['one character too many', `${WELL_FORMED_TOKEN}A`],
        ['with the + and / of plain base64', `${WELL_FORMED_TOKEN.slice(2)}+/`],
        ['with padding', `${WELL_FORMED_TOKEN.slice(1)}=`],
    ])('given a value %s, when a token is read from a cookie, then it is malformed and never reaches the database', (_case, malformedToken) => {
        expect(readSessionToken(malformedToken)).toEqual(fail({ code: 'malformed-session-token' }))
    })

    it('given a token and its hash, then the compiler never takes one for the other', () => {
        expectTypeOf<SessionToken>().not.toExtend<SessionTokenHash>()
        expectTypeOf<SessionTokenHash>().not.toExtend<SessionToken>()
    })
})
