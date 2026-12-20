import { describe, expect, expectTypeOf, it } from 'vitest'
import { createEmailAddress, type EmailAddress } from '../../../src/domain/account/emailAddress.ts'
import { fail, succeed } from '../../../src/domain/shared/errors/result.ts'

/** An address of exactly `length` characters, the domain included. */
const emailOfLength = (length: number) => `${'a'.repeat(length - '@example.com'.length)}@example.com`

describe('EmailAddress', () => {
    it('given an email with capitals and spaces around, when it is created, then it is stored trimmed and in lower case', () => {
        expect(createEmailAddress('  Ada.Lovelace@Example.COM ')).toEqual(succeed('ada.lovelace@example.com'))
    })

    it('given an email of 254 characters, when it is created, then it is accepted', () => {
        expect(createEmailAddress(emailOfLength(254)).ok).toBe(true)
    })

    it('given an email of 255 characters, when it is created, then it is refused', () => {
        expect(createEmailAddress(emailOfLength(255))).toEqual(fail('email-invalid'))
    })

    it.each(['ada.example.com', 'ada@', '@example.com', 'ada@example', 'ada lovelace@example.com', 'ada@@example.com'])(
        'given %j, when it is created, then it is refused',
        (notAnEmail) => {
            expect(createEmailAddress(notAnEmail)).toEqual(fail('email-invalid'))
        },
    )

    it('given a plain string, then the compiler does not take it for an EmailAddress', () => {
        expectTypeOf<string>().not.toExtend<EmailAddress>()
    })
})
