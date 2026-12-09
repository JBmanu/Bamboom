import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import type { ContractViolation } from '../../../../../src/adapters/inbound/http/validation/invalidFields.ts'
import { translateValidationErrors } from '../../../../../src/adapters/inbound/http/validation/translateValidationErrors.ts'

type FieldSchema = { minLength?: number; maxLength?: number }

const schemas = parse(readFileSync(new URL('../../../../../contract/openapi.yaml', import.meta.url), 'utf8')).components.schemas as Record<string, FieldSchema>

/** One error of the validator, written as it reports them: `/body/<field>` and `<check>.openapi.validation`. */
const violation = (field: string, check: string): ContractViolation => ({ path: `/body/${field}`, errorCode: `${check}.openapi.validation` })

describe('translateValidationErrors', () => {
    describe('required', () => {
        it.each([
            ['missing', {}, 'required'],
            ['empty', { username: '' }, 'minLength'],
            ['not text', { username: 42 }, 'type'],
            ['null', { username: null }, 'type'],
        ])('given a username that is %s, when it is translated, then the rule is required', (_state, body, check) => {
            expect(translateValidationErrors([violation('username', check)], body)).toEqual({ username: { rule: 'required' } })
        })

        it('given an empty email that also breaks its format, when it is translated, then the rule is still required', () => {
            expect(translateValidationErrors([violation('email', 'format')], { email: '' })).toEqual({ email: { rule: 'required' } })
        })
    })

    describe('each rule of the contract', () => {
        it.each([
            ['email', 'format', 'not-an-email', { rule: 'email-invalid' }],
            ['email', 'maxLength', `${'a'.repeat(250)}@b.it`, { rule: 'email-invalid' }],
            ['username', 'minLength', 'ab', { rule: 'username-too-short', limits: { minimum: 3 } }],
            ['username', 'maxLength', 'a'.repeat(21), { rule: 'username-too-long', limits: { maximum: 20 } }],
            ['username', 'pattern', 'ada lovelace', { rule: 'username-characters' }],
            ['password', 'minLength', 'short', { rule: 'password-too-short', limits: { minimum: 8 } }],
            ['password', 'maxLength', 'p'.repeat(129), { rule: 'password-too-long', limits: { maximum: 128 } }],
            ['code', 'minLength', '12', { rule: 'code-length', limits: { length: 6 } }],
            ['code', 'maxLength', '1234567', { rule: 'code-length', limits: { length: 6 } }],
            ['code', 'pattern', 'abcdef', { rule: 'code-digits-only' }],
        ])('given %s breaking %s, when it is translated, then the rule says which one', (field, check, value, fieldViolation) => {
            expect(translateValidationErrors([violation(field, check)], { [field]: value })).toEqual({ [field]: fieldViolation })
        })
    })

    describe('only the first rule of a field', () => {
        it.each([
            ['username', 'a!', ['minLength', 'pattern'], { rule: 'username-too-short', limits: { minimum: 3 } }],
            ['username', 'a!', ['pattern', 'minLength'], { rule: 'username-too-short', limits: { minimum: 3 } }],
            ['code', '12a', ['pattern', 'minLength'], { rule: 'code-length', limits: { length: 6 } }],
        ])('given %s %s breaking %j, when it is translated, then only the length is reported', (field, value, checks, fieldViolation) => {
            const violations = checks.map((check) => violation(field, check))

            expect(translateValidationErrors(violations, { [field]: value })).toEqual({ [field]: fieldViolation })
        })

        it('given several invalid fields, when they are translated, then each one has its own rule', () => {
            const violations = [violation('username', 'pattern'), violation('email', 'required'), violation('password', 'minLength')]

            expect(translateValidationErrors(violations, { username: 'a b', password: 'short' })).toEqual({
                username: { rule: 'username-characters' },
                email: { rule: 'required' },
                password: { rule: 'password-too-short', limits: { minimum: 8 } },
            })
        })
    })

    describe('what cannot be told as invalid-input', () => {
        it.each([
            ['a list', [violation('username', 'required')], ['ada']],
            ['no object at all', [violation('username', 'required')], null],
            ['the whole body', [{ path: '/body', errorCode: 'type.openapi.validation' }], {}],
            ['a part of a field', [{ path: '/body/username/0', errorCode: 'type.openapi.validation' }], { username: ['ada'] }],
            ['a field the contract does not know', [violation('isAdmin', 'additionalProperties')], { isAdmin: true }],
            ['a check no rule matches', [violation('username', 'enum')], { username: 'ada' }],
            ['a check without a name', [{ path: '/body/username' }], { username: 'ada' }],
            ['a known field next to an unknown one', [violation('username', 'pattern'), violation('isAdmin', 'additionalProperties')], { username: 'a b', isAdmin: true }],
            ['an inherited field name', [violation('constructor', 'required')], {}],
            ['an inherited check name', [violation('username', 'toString')], { username: 'ada' }],
            ['no violation', [], { username: 'ada' }],
        ])('given %s, when it is translated, then there is no translation', (_case, violations, body) => {
            expect(translateValidationErrors(violations, body)).toBeUndefined()
        })
    })

    describe('limits', () => {
        it.each([
            ['username', 'minLength', 'Username', { minimum: schemas.Username.minLength }],
            ['username', 'maxLength', 'Username', { maximum: schemas.Username.maxLength }],
            ['password', 'minLength', 'NewPassword', { minimum: schemas.NewPassword.minLength }],
            ['password', 'maxLength', 'NewPassword', { maximum: schemas.NewPassword.maxLength }],
            ['code', 'minLength', 'ResetCode', { length: schemas.ResetCode.minLength }],
        ])('given %s breaking %s, when it is translated, then its limits are the ones of %s in the contract', (field, check, _schema, limits) => {
            expect(translateValidationErrors([violation(field, check)], { [field]: 'x' })?.[field]?.limits).toEqual(limits)
        })
    })
})
