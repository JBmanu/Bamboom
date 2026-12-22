import type { AccountId, Player } from '../../../domain/account/account.ts'
import type { AccountAlreadyExists } from '../../../domain/account/accountRepository.ts'
import type { EmailAddress } from '../../../domain/account/emailAddress.ts'
import type { NewPassword } from '../../../domain/account/newPassword.ts'
import type { UnacceptablePassword } from '../../../domain/account/passwordPolicy.ts'
import type { TypedPassword } from '../../../domain/account/typedPassword.ts'
import type { Username } from '../../../domain/account/username.ts'
import type { TooManyAttempts } from '../../../domain/attempt-limits/attemptWindow.ts'
import type { SessionToken } from '../../../domain/session/sessionToken.ts'
import type { Failure } from '../../../domain/shared/errors/failures.ts'
import type { Result } from '../../../domain/shared/errors/result.ts'

/** A person just signed in: what they see, and the secret of their new session for the cookie. */
export type SignedIn = Readonly<{ player: Player; sessionToken: SessionToken }>

/** Values already checked: whoever calls a use case turns the raw input into value objects first. */
export type RegistrationCommand = Readonly<{ email: EmailAddress; username: Username; password: NewPassword }>
export type LogInCommand = Readonly<{ email: EmailAddress; password: TypedPassword }>

export type RegistrationRefused = UnacceptablePassword | AccountAlreadyExists
/** One failure for a wrong email and a wrong password: telling them apart would reveal who has an account. */
export type LogInRefused = Failure<'invalidCredentials'> | TooManyAttempts

/** Creates the account and signs the person in. */
export type Register = (command: RegistrationCommand) => Promise<Result<SignedIn, RegistrationRefused>>
/** Signs in with a new session each time, so a token known before the log-in is worth nothing after it. */
export type LogIn = (command: LogInCommand) => Promise<Result<SignedIn, LogInRefused>>
/** Who is signed in with this token: nobody (`undefined`) is an answer, not a failure. A missing cookie is no token. */
export type FetchCurrentPlayer = (sessionToken: SessionToken | undefined) => Promise<Player | undefined>
/** Which account owns this token, for the other services: the same lookup as `FetchCurrentPlayer`, answered with the id. */
export type IdentifyCurrentPlayer = (sessionToken: SessionToken | undefined) => Promise<AccountId | undefined>
/** Ends the session of this token; signing out with no session, or an ended one, is not a failure. */
export type LogOut = (sessionToken: SessionToken | undefined) => Promise<void>
