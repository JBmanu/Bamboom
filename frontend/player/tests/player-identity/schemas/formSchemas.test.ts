import { readFileSync } from 'node:fs'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { fail, type Result, succeed } from '../../../src/player-identity/errors/result'
import type { TranslatableMessage, ValidationFailure } from '../../../src/player-identity/errors/validationFailure'
import { formSchemas } from '../../../src/player-identity/schemas/formSchemas'
import { validateInput } from '../../../src/player-identity/schemas/validateInput'
import { IDENTITY_CONTRACT_FILE } from '../../utils/identityContractFile.ts'
import { ADA, ADA_CREDENTIALS } from '../../utils/testAccounts.ts'

/** The message a field shows, as the screen receives it. */
const messageOf = (key: string, values: TranslatableMessage['values'] = {}): TranslatableMessage => ({
    key: `playerIdentity.validation.${key}`,
    values
})

/** The failure of one invalid field, as the screen receives it. */
const invalidField = (field: string, key: string, values: TranslatableMessage['values'] = {}) =>
    fail({ kind: 'validation', fieldMessages: { [field]: messageOf(key, values) } })

describe('email (checked in the log-in form)', () => {
    it.each([
        ['', 'required'],
        ['   ', 'required'],
        ['ada', 'emailInvalid'],
        ['ada@', 'emailInvalid'],
        ['@example.com', 'emailInvalid'],
        ['ada lovelace@example.com', 'emailInvalid']
    ])('rejects "%s" with %s', (email, messageKey) => {
        expect(
            validateInput(formSchemas.logIn, {
                email,
                password: ADA.password
            })
        ).toEqual(invalidField('email', messageKey))
    })

    it('accepts a valid address', () => {
        expect(validateInput(formSchemas.logIn, ADA_CREDENTIALS).ok).toBe(true)
    })
})

describe('log-in password', () => {
    it('only has to be present: a short or old password must still be able to log in', () => {
        expect(
            validateInput(formSchemas.logIn, {
                email: ADA.email,
                password: 'x'
            })
        ).toEqual(succeed({ email: ADA.email, password: 'x' }))
    })

    it('is required', () => {
        expect(
            validateInput(formSchemas.logIn, {
                email: ADA.email,
                password: ''
            })
        ).toEqual(invalidField('password', 'required'))
    })
})

describe('username (checked in the registration form)', () => {
    it.each(['ada', 'ada_lovelace', 'A1_b2'])('accepts "%s"', (username) => {
        expect(
            validateInput(formSchemas.register, {
                username,
                email: ADA.email,
                password: ADA.password
            }).ok
        ).toBe(true)
    })

    it('trims the spaces around it', () => {
        const result = validateInput(formSchemas.register, {
            username: ' ada ',
            email: ADA.email,
            password: ADA.password
        })

        expect(result).toEqual(succeed({ username: 'ada', email: ADA.email, password: ADA.password }))
    })
})

describe('new password (checked in the registration form)', () => {
    it.each(['abcdefgh', '  spaces are fine  '])('accepts "%s" and keeps it as typed', (password) => {
        expect(validateInput(formSchemas.register, { username: 'ada', email: ADA.email, password })).toEqual(
            succeed({ username: 'ada', email: ADA.email, password })
        )
    })

    it('is required', () => {
        expect(validateInput(formSchemas.register, { username: 'ada', email: ADA.email, password: '' })).toEqual(invalidField('password', 'required'))
    })
})

describe('code request form', () => {
    it('asks for the email only', () => {
        expect(validateInput(formSchemas.codeRequest, { email: ADA.email })).toEqual(succeed({ email: ADA.email }))
    })

    it('rejects an invalid email', () => {
        expect(validateInput(formSchemas.codeRequest, { email: 'ada' })).toEqual(invalidField('email', 'emailInvalid'))
    })
})

describe('reset code', () => {
    it.each(['123456', '000000', ' 123456 '])('accepts "%s" and hands it over without spaces', (code) => {
        expect(validateInput(formSchemas.codeConfirmation, { code })).toEqual(succeed({ code: code.trim() }))
    })
})

describe('password reset form', () => {
    it('when the password is valid, the form hands over only the password', () => {
        const result = validateInput(formSchemas.passwordReset, { password: ADA.password })

        expect(result).toEqual(succeed({ password: ADA.password }))
    })
    it('when the password breaks the rules of the registration, the same message is shown', () => {
        const result = validateInput(formSchemas.passwordReset, { password: 'short' })

        expect(result).toEqual(invalidField('password', 'passwordTooShort', { minimum: 8 }))
    })
})

describe('Google profile form', () => {
    it('applies the username rules of the registration', () => {
        expect(validateInput(formSchemas.googleProfile, { username: 'ada_lovelace' }).ok).toBe(true)
        expect(validateInput(formSchemas.googleProfile, { username: 'ab' })).toEqual(invalidField('username', 'usernameTooShort', { minimum: 3 }))
    })
})

/** The rules of one field as the contract writes them. Like JSON Schema, lengths count code points, not UTF-16 units. */
type ContractFieldRules = Readonly<{ minLength?: number; maxLength?: number; pattern?: string }>
type ContractDocument = Readonly<{ components: Readonly<{ schemas: Readonly<Record<string, ContractFieldRules>> }> }>

const contractSchemas = (parse(readFileSync(IDENTITY_CONTRACT_FILE, 'utf8')) as ContractDocument).components.schemas

/** One rule of one schema of the contract; a rule that disappears from the contract fails the test instead of passing it. */
function contractRule<Rule extends keyof ContractFieldRules>(schemaName: string, rule: Rule): NonNullable<ContractFieldRules[Rule]> {
    const value = contractSchemas[schemaName]?.[rule]
    if (value === undefined) throw new Error(`the contract has no ${rule} for ${schemaName}`)
    return value as NonNullable<ContractFieldRules[Rule]>
}

const EMAIL_MAXIMUM = contractRule('Email', 'maxLength')
const USERNAME_MINIMUM = contractRule('Username', 'minLength')
const USERNAME_MAXIMUM = contractRule('Username', 'maxLength')
const USERNAME_PATTERN = new RegExp(contractRule('Username', 'pattern'))
const NEW_PASSWORD_MINIMUM = contractRule('NewPassword', 'minLength')
const NEW_PASSWORD_MAXIMUM = contractRule('NewPassword', 'maxLength')
const TYPED_PASSWORD_MINIMUM = contractRule('TypedPassword', 'minLength')
const RESET_CODE_MINIMUM = contractRule('ResetCode', 'minLength')
const RESET_CODE_MAXIMUM = contractRule('ResetCode', 'maxLength')
const RESET_CODE_PATTERN = new RegExp(contractRule('ResetCode', 'pattern'))

const ACCEPTED = 'accepted'
/** Ten times the default of fast-check: one wrong character at an exact length is rare, and the checks take milliseconds. */
const THOROUGH = { numRuns: 1000 }
const EMAIL_DOMAIN = '@example.com'
/** Outside the basic plane: one code point, two UTF-16 units. */
const EMOJI = '🐼'

/** What a form says about one of its fields: accepted, or the first message it shows. */
function verdictOn<Field extends string>(result: Result<unknown, ValidationFailure<Field>>, field: Field) {
    return result.ok ? ACCEPTED : result.failure.fieldMessages[field]
}

const verdictOnEmail = (email: string) => verdictOn(validateInput(formSchemas.codeRequest, { email }), 'email')
const verdictOnUsername = (username: string) => verdictOn(validateInput(formSchemas.googleProfile, { username }), 'username')
const verdictOnNewPassword = (password: string) => verdictOn(validateInput(formSchemas.passwordReset, { password }), 'password')
const verdictOnTypedPassword = (password: string) => verdictOn(validateInput(formSchemas.logIn, { email: ADA.email, password }), 'password')
const verdictOnResetCode = (code: string) => verdictOn(validateInput(formSchemas.codeConfirmation, { code }), 'code')

const countCodePoints = (text: string) => [...text].length

/**
 * Texts of allowed characters only, and the same texts with one wrong character put in:
 * random texts almost never reach a limit with allowed characters alone.
 */
function charactersAround(allowed: fc.Arbitrary<string>, wrong: fc.Arbitrary<string>, longest: number) {
    // The length is drawn first: arrays of fast-check stay short, and the limits would never be reached.
    const allowedOnly = fc.integer({ min: 0, max: longest }).chain((length) => fc.array(allowed, { minLength: length, maxLength: length }))
    const withOneWrong = fc
        .tuple(allowedOnly, wrong, fc.nat())
        .map(([characters, wrongCharacter, position]) => characters.toSpliced(position % (characters.length + 1), 0, wrongCharacter))
    return fc.oneof(allowedOnly, withOneWrong).map((characters) => characters.join(''))
}

/** Any code points, spaces and emoji included, with the length drawn first for the same reason. */
const textOfAnyCharacters = (longest: number) =>
    fc.integer({ min: 1, max: longest }).chain((length) => fc.string({ unit: 'binary', minLength: length, maxLength: length }))

const emailOfLength = (length: number) => 'a'.repeat(length - EMAIL_DOMAIN.length) + EMAIL_DOMAIN

describe('the form rules against the identity contract', () => {
    describe('email', () => {
        it('given the longest email the contract allows, when it is checked, then it is accepted', () => {
            expect(verdictOnEmail(emailOfLength(EMAIL_MAXIMUM))).toBe(ACCEPTED)
        })

        it('given an email one character longer than the contract allows, when it is checked, then it is refused as not an email', () => {
            expect(verdictOnEmail(emailOfLength(EMAIL_MAXIMUM + 1))).toMatchObject({ key: messageOf('emailInvalid').key })
        })
    })

    describe('username', () => {
        it('given any username, when it is checked, then the form answers like the contract: spaces trimmed, lengths in code points, then the characters', async () => {
            const usernames = charactersAround(fc.constantFrom('a', 'Z', '7', '_'), fc.constantFrom('-', ' ', 'à', EMOJI), USERNAME_MAXIMUM + 2)
            await fc.assert(
                fc.property(usernames, (username) => {
                    const trimmed = username.trim()
                    const length = countCodePoints(trimmed)
                    const expected =
                        trimmed === ''
                            ? messageOf('required')
                            : length < USERNAME_MINIMUM
                              ? messageOf('usernameTooShort', { minimum: USERNAME_MINIMUM })
                              : length > USERNAME_MAXIMUM
                                ? messageOf('usernameTooLong', { maximum: USERNAME_MAXIMUM })
                                : USERNAME_PATTERN.test(trimmed)
                                  ? ACCEPTED
                                  : messageOf('usernameCharacters')

                    expect(verdictOnUsername(username)).toEqual(expected)
                }),
                THOROUGH
            )
        })
    })

    describe('new password', () => {
        it('given any password, when it is chosen, then it is accepted exactly when its code points are within the limits of the contract', async () => {
            await fc.assert(
                fc.property(textOfAnyCharacters(NEW_PASSWORD_MAXIMUM + 2), (password) => {
                    const length = countCodePoints(password)
                    const expected =
                        length < NEW_PASSWORD_MINIMUM
                            ? messageOf('passwordTooShort', { minimum: NEW_PASSWORD_MINIMUM })
                            : length > NEW_PASSWORD_MAXIMUM
                              ? messageOf('passwordTooLong', { maximum: NEW_PASSWORD_MAXIMUM })
                              : ACCEPTED

                    expect(verdictOnNewPassword(password)).toEqual(expected)
                }),
                THOROUGH
            )
        })

        it('given a password of emoji one short of the minimum, when it is chosen, then it is refused as too short', () => {
            expect(verdictOnNewPassword(EMOJI.repeat(NEW_PASSWORD_MINIMUM - 1))).toEqual(
                messageOf('passwordTooShort', { minimum: NEW_PASSWORD_MINIMUM })
            )
        })

        it('given a password of emoji as long as the maximum, when it is chosen, then it is accepted', () => {
            expect(verdictOnNewPassword(EMOJI.repeat(NEW_PASSWORD_MAXIMUM))).toBe(ACCEPTED)
        })
    })

    describe('typed password', () => {
        it('given the shortest password the contract allows at the log-in, when it is typed, then it is accepted', () => {
            expect(verdictOnTypedPassword(EMOJI.repeat(TYPED_PASSWORD_MINIMUM))).toBe(ACCEPTED)
        })
    })

    describe('reset code', () => {
        it('given any code, when it is confirmed, then the form answers like the contract: spaces trimmed, the length first, then the digits', async () => {
            const codes = charactersAround(fc.constantFrom('0', '5', '9'), fc.constantFrom('a', ' ', '١', EMOJI), RESET_CODE_MAXIMUM + 1)
            await fc.assert(
                fc.property(codes, (code) => {
                    const trimmed = code.trim()
                    const length = countCodePoints(trimmed)
                    const expected =
                        trimmed === ''
                            ? messageOf('required')
                            : length < RESET_CODE_MINIMUM || length > RESET_CODE_MAXIMUM
                              ? messageOf('codeLength', { length: RESET_CODE_MAXIMUM })
                              : RESET_CODE_PATTERN.test(trimmed)
                                ? ACCEPTED
                                : messageOf('codeDigitsOnly')

                    expect(verdictOnResetCode(code)).toEqual(expected)
                }),
                THOROUGH
            )
        })
    })
})
