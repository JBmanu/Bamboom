import fc from 'fast-check'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { type ResetToken, type ResetTokenHash, readResetToken } from '../../../src/domain/password-reset/resetToken.ts'
import type { SessionToken } from '../../../src/domain/session/sessionToken.ts'
import { internalFailures } from '../../../src/domain/shared/failures.ts'
import { fail, succeed } from '../../../src/domain/shared/result.ts'

/** 32 random bytes in base64url, without padding: what the service puts in the reset cookie. */
const WELL_FORMED_TOKEN = 'UmVzZXQtdG9rZW4tZm9yLXRoZS1wYXNzd29yZC1yZXM'

describe('ResetToken', () => {
    it('given any 43 base64url characters, when a token is read from the reset cookie, then it is a reset token', () => {
        fc.assert(
            fc.property(fc.stringMatching(/^[A-Za-z0-9_-]{43}$/), (token) => {
                expect(readResetToken(token)).toEqual(succeed(token))
            }),
        )
    })

    it.each([
        ['empty', ''],
        ['one character short', WELL_FORMED_TOKEN.slice(1)],
        ['one character too many', `${WELL_FORMED_TOKEN}A`],
        ['with the + and / of plain base64', `${WELL_FORMED_TOKEN.slice(2)}+/`],
        ['with padding', `${WELL_FORMED_TOKEN.slice(1)}=`],
    ])('given a value %s, when a token is read from the reset cookie, then it is malformed and never reaches the database', (_case, malformedToken) => {
        expect(readResetToken(malformedToken)).toEqual(fail(internalFailures.malformedResetToken))
    })

    it('given a reset token, its hash and a session token, then the compiler never takes one for another', () => {
        expectTypeOf<ResetToken>().not.toExtend<ResetTokenHash>()
        expectTypeOf<ResetTokenHash>().not.toExtend<ResetToken>()
        expectTypeOf<ResetToken>().not.toExtend<SessionToken>()
        expectTypeOf<SessionToken>().not.toExtend<ResetToken>()
    })
})
