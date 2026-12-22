import { type Failure, failures } from '../shared/errors/failures.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { countCodePoints } from '../shared/validation/countCodePoints.ts'
import { commonPasswords } from './commonPasswords.ts'
import type { EmailAddress } from './emailAddress.ts'
import type { NewPassword } from './newPassword.ts'
import type { Username } from './username.ts'

const SERVICE_NAME = 'bamboom'
/** A shorter part says nothing about its owner: two letters appear in too many good passwords. */
const SHORTEST_GUESSABLE_PART = 3

/** Why a password that follows the length rules is still refused. */
export type UnacceptablePassword = Failure<'passwordTooCommon'>
/** Who chooses the password: their names must not be in it. */
export type PasswordOwner = Readonly<{ username: Username; email: EmailAddress }>

function guessablePartsOf({ username, email }: PasswordOwner): string[] {
    const emailLocalPart = email.split('@')[0]
    return [username.toLowerCase(), emailLocalPart, SERVICE_NAME].filter((part) => countCodePoints(part) >= SHORTEST_GUESSABLE_PART)
}

/** Common passwords and those built on the owner's names are the first an attacker tries, whatever their letter case. */
export function checkPasswordAcceptable(password: NewPassword, owner: PasswordOwner): Result<NewPassword, UnacceptablePassword> {
    const comparablePassword = password.toLowerCase()
    const isGuessable = commonPasswords.has(comparablePassword) || guessablePartsOf(owner).some((part) => comparablePassword.includes(part))
    return isGuessable ? fail(failures.passwordTooCommon) : succeed(password)
}
