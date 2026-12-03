import { describe, expect, it } from 'vitest'
import { convertCamelToKebabCase, convertKebabToCamelCase } from '../../src/utils/caseConversion.ts'

describe('case conversion', () => {
    it.each([
        ['player-identity', 'playerIdentity'],
        ['code-digits-only', 'codeDigitsOnly'],
        ['required', 'required']
    ])('given %s, when it is converted to camel case, then it becomes %s', (kebabCase, camelCase) => {
        expect(convertKebabToCamelCase(kebabCase)).toBe(camelCase)
    })

    it.each([
        ['playerIdentity', 'player-identity'],
        ['codeDigitsOnly', 'code-digits-only'],
        ['required', 'required']
    ])('given %s, when it is converted to kebab case, then it becomes %s', (camelCase, kebabCase) => {
        expect(convertCamelToKebabCase(camelCase)).toBe(kebabCase)
    })
})
