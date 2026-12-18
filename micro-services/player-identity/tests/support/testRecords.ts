import { type Account, accountIdFrom, passwordHashFrom, registerAccount } from '../../src/domain/account/account.ts'
import { startPasswordReset } from '../../src/domain/password-reset/passwordReset.ts'
import { resetCodeHashFrom } from '../../src/domain/password-reset/resetCode.ts'
import { resetTokenHashFrom } from '../../src/domain/password-reset/resetToken.ts'
import { openSession } from '../../src/domain/session/session.ts'
import { sessionTokenHashFrom } from '../../src/domain/session/sessionToken.ts'
import { instantAt } from '../../src/domain/shared/time.ts'
import { validEmail, validUsername } from './validValues.ts'

/** The moment the records of the tests are made, unless a test says otherwise. */
const RECORDED_AT = 1_000

/** An account built from a name (`account-of-ada`, `ada@example.com`, `hash-of-ada`); `changes` sets any field. */
export function accountOf(name: string, changes: Partial<Account> = {}): Account {
    const account = registerAccount({
        id: accountIdFrom(`account-of-${name}`),
        email: validEmail(`${name}@example.com`),
        username: validUsername(name),
        passwordHash: passwordHashFrom(`hash-of-${name}`),
        now: instantAt(RECORDED_AT),
    })
    return { ...account, ...changes }
}

/** A session of `owner` on one device, stored under the hash `hash-of-ada-laptop`. */
export function sessionOf(owner: string, device = 'laptop') {
    return openSession({
        tokenHash: sessionTokenHashFrom(`hash-of-${owner}-${device}`),
        accountId: accountIdFrom(`account-of-${owner}`),
        now: instantAt(RECORDED_AT),
    })
}

/** A reset of `name`, requested at `requestedAt`; without an account for an email nobody uses. */
export function passwordResetOf(name: string, { requestedAt = RECORDED_AT, hasAccount = true } = {}) {
    return startPasswordReset({
        email: validEmail(`${name}@example.com`),
        accountId: hasAccount ? accountIdFrom(`account-of-${name}`) : undefined,
        tokenHash: resetTokenHashFrom(`token-hash-of-${name}-${requestedAt}`),
        codeHash: resetCodeHashFrom(`code-hash-of-${name}-${requestedAt}`),
        now: instantAt(requestedAt),
    })
}
