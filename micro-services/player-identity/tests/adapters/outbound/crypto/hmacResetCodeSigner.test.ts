import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { createHmacResetCodeSigner } from '../../../../src/adapters/outbound/crypto/hmacResetCodeSigner.ts'
import { type ResetCode, readResetCode, resetCodeHashFrom } from '../../../../src/domain/password-reset/resetCode.ts'

function resetCodeOf(rawCode: string): ResetCode {
    const code = readResetCode(rawCode)
    if (!code.ok) throw new Error(`${rawCode} should be a reset code`)
    return code.value
}

const SECRET = 'a-secret-of-the-tests-at-least-32-characters'
const ANOTHER_SECRET = 'another-secret-of-the-tests-32-characters-long'
const CODE = resetCodeOf('012345')
/** Computed outside the service (Python `hmac` with SHA-256 and SECRET), so the test does not trust the code it checks. */
const HMAC_OF_CODE = '029aee0ff9fa6f5745894892f63dc03458698156bf336bc393647e915d800b0f'
const sixDigitCode = fc.integer({ min: 0, max: 999_999 }).map((number) => resetCodeOf(String(number).padStart(6, '0')))

describe('the HMAC reset code signer', () => {
    const signer = createHmacResetCodeSigner(SECRET)

    it('given a code, when it is signed, then the signature is its HMAC-SHA-256 with the secret, in hexadecimal', () => {
        expect(signer.signResetCode(CODE)).toBe(HMAC_OF_CODE)
    })

    it('given the same code and another secret, when it is signed, then the signature differs: the database alone gives nothing', () => {
        expect(createHmacResetCodeSigner(ANOTHER_SECRET).signResetCode(CODE)).not.toBe(HMAC_OF_CODE)
    })

    it('given any code, when the typed code is checked against its own signature, then it matches', () => {
        fc.assert(
            fc.property(sixDigitCode, (code) => {
                expect(signer.resetCodeMatches(code, signer.signResetCode(code))).toBe(true)
            }),
        )
    })

    it('given any two different codes, when one is checked against the signature of the other, then it does not match', () => {
        fc.assert(
            fc.property(sixDigitCode, sixDigitCode, (typedCode, signedCode) => {
                fc.pre(typedCode !== signedCode)

                expect(signer.resetCodeMatches(typedCode, signer.signResetCode(signedCode))).toBe(false)
            }),
        )
    })

    it('given a stored signature of the wrong length, when a code is checked against it, then it does not match and nothing throws', () => {
        expect(signer.resetCodeMatches(CODE, resetCodeHashFrom('029aee'))).toBe(false)
    })
})
