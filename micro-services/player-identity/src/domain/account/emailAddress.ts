import type { Branded } from '../shared/branded.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { countCodePoints } from '../shared/validation/countCodePoints.ts'
import { fieldRules } from '../shared/validation/fieldRules.ts'
import { fieldLimits } from './fieldLimits.ts'

/** An email as the service stores and compares it: no surrounding spaces, all in lower case. */
export type EmailAddress = Branded<string, 'EmailAddress'>

/** The rule of the contract that a wrong email breaks. */
export type InvalidEmail = typeof fieldRules.emailInvalid

/** The only way to get an `EmailAddress`: a string that is not one never reaches the domain. */
export function createEmailAddress(rawEmail: string): Result<EmailAddress, InvalidEmail> {
    const email = rawEmail.trim().toLowerCase()
    if (countCodePoints(email) > fieldLimits.email.maximumLength) return fail(fieldRules.emailInvalid)
    if (!fieldLimits.email.emailShape.test(email)) return fail(fieldRules.emailInvalid)
    return succeed(email as EmailAddress)
}
