import { createEmailAddress, type EmailAddress } from '../../src/domain/account/emailAddress.ts'
import { createNewPassword, type NewPassword } from '../../src/domain/account/newPassword.ts'
import { createTypedPassword, type TypedPassword } from '../../src/domain/account/typedPassword.ts'
import { createUsername, type Username } from '../../src/domain/account/username.ts'
import { type ResetCode, readResetCode } from '../../src/domain/password-reset/resetCode.ts'
import { type ResetToken, readResetToken } from '../../src/domain/password-reset/resetToken.ts'
import { readSessionToken, type SessionToken } from '../../src/domain/session/sessionToken.ts'
import type { Result } from '../../src/domain/shared/errors/result.ts'

/** Values of the domain made from text a test knows to be valid. */

/** The value of a constructor the test knows to succeed: a wrong example stops the test at once, with its text. */
function successfulValueOf<Value>(outcome: Result<Value, unknown>, rawValue: string): Value {
    if (!outcome.ok) throw new Error(`${rawValue} should be valid, but it breaks ${String(outcome.failure)}`)
    return outcome.value
}

export const validEmail = (rawEmail: string): EmailAddress => successfulValueOf(createEmailAddress(rawEmail), rawEmail)
export const validUsername = (rawUsername: string): Username => successfulValueOf(createUsername(rawUsername), rawUsername)
export const validNewPassword = (rawPassword: string): NewPassword => successfulValueOf(createNewPassword(rawPassword), rawPassword)
export const validTypedPassword = (rawPassword: string): TypedPassword => successfulValueOf(createTypedPassword(rawPassword), rawPassword)
export const validSessionToken = (rawToken: string): SessionToken => successfulValueOf(readSessionToken(rawToken), rawToken)
export const validResetToken = (rawToken: string): ResetToken => successfulValueOf(readResetToken(rawToken), rawToken)
export const validResetCode = (rawCode: string): ResetCode => successfulValueOf(readResetCode(rawCode), rawCode)
