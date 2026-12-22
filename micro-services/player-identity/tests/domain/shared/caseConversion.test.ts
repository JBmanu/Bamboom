import * as fc from 'fast-check'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { type CamelToKebabCase, codesNamed, convertCamelToKebabCase, kebabCaseNamed } from '../../../src/domain/shared/caseConversion.ts'

const lowerCaseWord = fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/)
const capitalizedWord = fc.stringMatching(/^[A-Z][a-z0-9]{0,7}$/)

describe('convertCamelToKebabCase', () => {
    it('given any camelCase name, when it is converted, then its words are joined by hyphens, all in lower case', async () => {
        await fc.assert(
            fc.property(lowerCaseWord, fc.array(capitalizedWord, { maxLength: 4 }), (firstWord, otherWords) => {
                const camelCaseName = firstWord + otherWords.join('')
                const kebabCaseName = [firstWord, ...otherWords.map((word) => word.toLowerCase())].join('-')

                expect(convertCamelToKebabCase(camelCaseName)).toBe(kebabCaseName)
            }),
        )
    })

    it('given a literal name, then the compiler knows its kebab-case form too', () => {
        expectTypeOf(convertCamelToKebabCase('tooManyAttempts')).toEqualTypeOf<'too-many-attempts'>()
        expectTypeOf<CamelToKebabCase<'resetCode2Invalid'>>().toEqualTypeOf<'reset-code2-invalid'>()
    })
})

describe('codesNamed', () => {
    it('given some names, when a catalog is built from them, then each name holds its own code in kebab-case', () => {
        expect(codesNamed('resetCodeExpired', 'tooManyAttempts')).toEqual({
            resetCodeExpired: { code: 'reset-code-expired' },
            tooManyAttempts: { code: 'too-many-attempts' },
        })
    })

    it('given literal names, then the compiler knows each code as a literal', () => {
        expectTypeOf(codesNamed('resetCodeExpired').resetCodeExpired.code).toEqualTypeOf<'reset-code-expired'>()
    })
})

describe('kebabCaseNamed', () => {
    it('given some names, when a catalog is built from them, then each name holds itself in kebab-case', () => {
        expect(kebabCaseNamed('required', 'usernameTooShort')).toEqual({ required: 'required', usernameTooShort: 'username-too-short' })
    })

    it('given literal names, then the compiler knows each value as a literal', () => {
        expectTypeOf(kebabCaseNamed('usernameTooShort').usernameTooShort).toEqualTypeOf<'username-too-short'>()
    })
})
