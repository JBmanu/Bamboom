import { describe, expect, it } from 'vitest'
import { translateInvalidInput } from '../../../../src/player-identity/api/http/translateInvalidInput.ts'
import { validationMessageKeys } from '../../../../src/player-identity/schemas/validationMessageKeys.ts'

const REGISTER_FIELDS = ['username', 'email', 'password'] as const

describe('translateInvalidInput', () => {
    it('given a field that broke a rule without numbers, when the fields are translated, then the field has the message of that rule and no values', () => {
        expect(translateInvalidInput({ email: { rule: 'email-invalid' } }, REGISTER_FIELDS)).toEqual({
            kind: 'validation',
            fieldMessages: { email: { key: validationMessageKeys.emailInvalid, values: {} } }
        })
    })

    it('given a rule with limits, when the fields are translated, then the message carries the numbers of the rule', () => {
        expect(translateInvalidInput({ username: { rule: 'username-too-short', limits: { minimum: 3 } } }, REGISTER_FIELDS)).toEqual({
            kind: 'validation',
            fieldMessages: { username: { key: validationMessageKeys.usernameTooShort, values: { minimum: 3 } } }
        })
    })

    it('given a rule of three words, when the fields are translated, then every word after the first starts with a capital letter', () => {
        expect(translateInvalidInput({ code: { rule: 'code-digits-only' } }, ['code'])).toEqual({
            kind: 'validation',
            fieldMessages: { code: { key: validationMessageKeys.codeDigitsOnly, values: {} } }
        })
    })

    it('given several invalid fields, when the fields are translated, then each field has its own message', () => {
        const invalidFields = { email: { rule: 'required' }, password: { rule: 'password-too-long', limits: { maximum: 128 } } }

        expect(translateInvalidInput(invalidFields, REGISTER_FIELDS)).toEqual({
            kind: 'validation',
            fieldMessages: {
                email: { key: validationMessageKeys.required, values: {} },
                password: { key: validationMessageKeys.passwordTooLong, values: { maximum: 128 } }
            }
        })
    })

    it.each([
        ['no fields at all', {}],
        ['a rule the client does not know', { username: { rule: 'username-too-funny' } }],
        ['a rule named like a property every object has', { username: { rule: 'constructor' } }],
        ['a field the form does not have', { nickname: { rule: 'required' } }],
        ['limits that are not numbers', { username: { rule: 'username-too-short', limits: { minimum: '3' } } }],
        ['a rule written as text instead of an object', { username: 'username-too-short' }],
        ['fields that are not an object', 'username-too-short'],
        ['fields that are a list', [{ rule: 'required' }]],
        ['nothing', null]
    ])('given %s, when the fields are translated, then nothing is translated', (_case, invalidFields) => {
        expect(translateInvalidInput(invalidFields, REGISTER_FIELDS)).toBeUndefined()
    })
})
