import { createEmailAddress, type EmailAddress } from '../../src/domain/account/emailAddress.ts'
import { createNewPassword, type NewPassword } from '../../src/domain/account/newPassword.ts'
import { createUsername, type Username } from '../../src/domain/account/username.ts'
import type { Result } from '../../src/domain/shared/errors/result.ts'

/** The value of a constructor the test knows to succeed: a wrong example stops the test at once, with its text. */
function successfulValueOf<Value>(outcome: Result<Value, unknown>, rawValue: string): Value {
    if (!outcome.ok) throw new Error(`${rawValue} should be valid, but it breaks ${String(outcome.failure)}`)
    return outcome.value
}

export const validEmail = (rawEmail: string): EmailAddress => successfulValueOf(createEmailAddress(rawEmail), rawEmail)
export const validUsername = (rawUsername: string): Username => successfulValueOf(createUsername(rawUsername), rawUsername)
export const validNewPassword = (rawPassword: string): NewPassword => successfulValueOf(createNewPassword(rawPassword), rawPassword)
