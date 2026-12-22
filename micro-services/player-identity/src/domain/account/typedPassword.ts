import type { Branded } from '../shared/branded.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { fieldRules } from '../shared/validation/fieldRules.ts'

/** A password typed at the log-in, kept exactly as typed so it matches the one that was hashed. */
export type TypedPassword = Branded<string, 'TypedPassword'>
/** The only rule of a typed password: it must be there. */
export type InvalidTypedPassword = typeof fieldRules.required

/** Only presence is checked, so the length rules can change without locking out older passwords. */
export function createTypedPassword(rawPassword: string): Result<TypedPassword, InvalidTypedPassword> {
    if (rawPassword === '') return fail(fieldRules.required)
    return succeed(rawPassword as TypedPassword)
}
