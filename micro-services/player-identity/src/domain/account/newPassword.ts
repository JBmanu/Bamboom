import type { Branded } from '../shared/branded.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { countCodePoints } from '../shared/validation/countCodePoints.ts'
import { fieldRules } from '../shared/validation/fieldRules.ts'
import { fieldLimits } from './fieldLimits.ts'

/** A password being chosen, kept exactly as typed: spaces and every character are part of it. */
export type NewPassword = Branded<string, 'NewPassword'>
/** The rules of the contract that a new password breaks. */
export type InvalidNewPassword = typeof fieldRules.passwordTooShort | typeof fieldRules.passwordTooLong

/** Counts code points like the contract, so an emoji is one character. */
export function createNewPassword(rawPassword: string): Result<NewPassword, InvalidNewPassword> {
    const length = countCodePoints(rawPassword)
    if (length < fieldLimits.newPassword.minimumLength) return fail(fieldRules.passwordTooShort)
    if (length > fieldLimits.newPassword.maximumLength) return fail(fieldRules.passwordTooLong)
    return succeed(rawPassword as NewPassword)
}
