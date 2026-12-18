import fc from 'fast-check'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { type ResetCode, type ResetCodeHash, readResetCode } from '../../../src/domain/password-reset/resetCode.ts'
import { internalFailures } from '../../../src/domain/shared/failures.ts'
import { fail, succeed } from '../../../src/domain/shared/result.ts'

const SIX_DIGITS = /^[0-9]{6}$/

describe('ResetCode', () => {
    it('given any six digits, leading zeros included, when a code is read, then it is a reset code', () => {
        fc.assert(
            fc.property(fc.integer({ min: 0, max: 999_999 }), (number) => {
                const sixDigits = String(number).padStart(6, '0')
                expect(readResetCode(sixDigits)).toEqual(succeed(sixDigits))
            }),
        )
    })

    it('given any text that is not six digits, when a code is read, then it is malformed', () => {
        fc.assert(
            fc.property(
                fc.string({ unit: 'grapheme', maxLength: 10 }).filter((text) => !SIX_DIGITS.test(text)),
                (text) => {
                    expect(readResetCode(text)).toEqual(fail(internalFailures.malformedResetCode))
                },
            ),
        )
    })

    it.each([
        ['digits of another script', '١٢٣٤٥٦'],
        ['full-width digits', '１２３４５６'],
        ['six digits with a space', '123 456'],
    ])('given %s, when a code is read, then it is malformed: only the six ASCII digits of the mail count', (_case, text) => {
        expect(readResetCode(text)).toEqual(fail({ code: 'malformed-reset-code' }))
    })

    it('given a code and its hash, then the compiler never takes one for the other', () => {
        expectTypeOf<ResetCode>().not.toExtend<ResetCodeHash>()
        expectTypeOf<ResetCodeHash>().not.toExtend<ResetCode>()
    })
})
