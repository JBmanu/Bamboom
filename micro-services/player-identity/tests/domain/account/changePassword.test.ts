import fc from 'fast-check'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { accountIdFrom, passwordHashFrom, registerAccount } from '../../../src/domain/account/account.ts'
import { changePassword } from '../../../src/domain/account/changePassword.ts'
import { instantAt } from '../../../src/domain/shared/time.ts'
import { validEmail, validUsername } from '../../support/accountValues.ts'

const REGISTERED_AT = 1_000
/** A new account each time: a test that changed it by mistake cannot hide the mistake from another. */
const registerAda = () =>
    registerAccount({
        id: accountIdFrom('account-ada'),
        email: validEmail('ada@example.com'),
        username: validUsername('Ada_99'),
        passwordHash: passwordHashFrom('hash-of-the-old-password'),
        now: instantAt(REGISTERED_AT),
    })

describe('changePassword', () => {
    it('given any new hash, when the password changes, then only the hash of the account changes', () => {
        fc.assert(
            fc.property(fc.string({ minLength: 1 }), (newHash) => {
                const ada = registerAda()

                const { account } = changePassword({ account: ada, passwordHash: passwordHashFrom(newHash), now: instantAt(REGISTERED_AT + 1) })

                expect(account).toEqual({ ...ada, passwordHash: newHash })
            }),
        )
    })

    it('given an account, when its password changes, then a password-changed event tells which account and when', () => {
        const changedAt = REGISTERED_AT + 60_000

        const { event } = changePassword({ account: registerAda(), passwordHash: passwordHashFrom('hash-of-the-new-password'), now: instantAt(changedAt) })

        expect(event).toEqual({ type: 'password-changed', accountId: 'account-ada', occurredAt: changedAt })
    })

    it('given the account before the change, when the password changes, then that account is left as it was', () => {
        const ada = registerAda()

        changePassword({ account: ada, passwordHash: passwordHashFrom('hash-of-the-new-password'), now: instantAt(REGISTERED_AT + 1) })

        expect(ada).toEqual(registerAda())
    })

    it('given a plain string, then the compiler refuses it as the new hash: only a hasher gives one', () => {
        expectTypeOf(changePassword).parameter(0).toHaveProperty('passwordHash').not.toEqualTypeOf<string>()
    })
})
