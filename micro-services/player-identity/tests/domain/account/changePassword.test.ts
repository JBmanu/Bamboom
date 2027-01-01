import * as fc from 'fast-check'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { passwordHashFrom } from '../../../src/domain/account/account.ts'
import { changePassword } from '../../../src/domain/account/changePassword.ts'
import { instantAt } from '../../../src/domain/shared/time.ts'
import { accountOf } from '../../support/testRecords.ts'

const REGISTERED_AT = 1_000
/** A new account each time: a test that changed it by mistake cannot hide the mistake from another. */
const registerAda = () => accountOf('ada', { passwordHash: passwordHashFrom('hash-of-the-old-password') })

describe('changePassword', () => {
    it('given any new hash, when the password changes, then only the hash of the account changes', async () => {
        await fc.assert(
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

        expect(event).toEqual({ type: 'password-changed', accountId: 'account-of-ada', occurredAt: changedAt })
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
