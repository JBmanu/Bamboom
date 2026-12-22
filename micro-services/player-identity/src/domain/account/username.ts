import type { Branded } from '../shared/branded.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { countCodePoints } from '../shared/validation/countCodePoints.ts'
import { fieldRules } from '../shared/validation/fieldRules.ts'
import { fieldLimits } from './fieldLimits.ts'

/** A nickname as the player chose it: letter case kept, surrounding spaces removed. */
export type Username = Branded<string, 'Username'>
/** The form nicknames are compared in: `Ada` and `ada` are the same name, so the index is on the key. */
export type UsernameKey = Branded<string, 'UsernameKey'>
/** The rules of the contract that a wrong nickname breaks. */
export type InvalidUsername = typeof fieldRules.usernameTooShort | typeof fieldRules.usernameTooLong | typeof fieldRules.usernameCharacters

/** Length before characters, in the order of the contract, so the service and the validator report the same rule. */
export function createUsername(rawUsername: string): Result<Username, InvalidUsername> {
    const username = rawUsername.trim()
    const length = countCodePoints(username)
    if (length < fieldLimits.username.minimumLength) return fail(fieldRules.usernameTooShort)
    if (length > fieldLimits.username.maximumLength) return fail(fieldRules.usernameTooLong)
    if (!fieldLimits.username.allowedCharacters.test(username)) return fail(fieldRules.usernameCharacters)
    return succeed(username as Username)
}

/** Only a nickname already created gets a key: a raw string never reaches the unique index. */
export function usernameKeyOf(username: Username): UsernameKey {
    return username.toLowerCase() as UsernameKey
}
