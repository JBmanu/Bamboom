import type { EmailAddress } from '../../../domain/account/emailAddress.ts'
import type { NewPassword } from '../../../domain/account/newPassword.ts'
import type { UnacceptablePassword } from '../../../domain/account/passwordPolicy.ts'
import type { TooManyAttempts } from '../../../domain/attempt-limits/attemptWindow.ts'
import type { NewPasswordRefusal, ResetCodeRefusal } from '../../../domain/password-reset/passwordReset.ts'
import type { ResetCode } from '../../../domain/password-reset/resetCode.ts'
import type { ResetToken } from '../../../domain/password-reset/resetToken.ts'
import type { Result } from '../../../domain/shared/errors/result.ts'
import type { Instant } from '../../../domain/shared/time.ts'
import type { MailLanguage } from '../outbound/mailer.ts'

/** Values already checked, as for the account use cases. `language` is the one the person reads the app in. */
export type ResetCodeRequest = Readonly<{ email: EmailAddress; language: MailLanguage }>
/** The secret of the reset cookie, and from when the same email may ask again. The same for a registered email and an unknown one (D8). */
export type ResetCodeRequested = Readonly<{ resetToken: ResetToken; resendAllowedAt: Instant }>
/** A missing cookie is no token. */
export type ResetCodeConfirmation = Readonly<{ resetToken: ResetToken | undefined; code: ResetCode }>
export type NewPasswordChoice = Readonly<{ resetToken: ResetToken | undefined; password: NewPassword }>

/** Starts a reset and mails a code, only to a registered email; the answer never tells which one it was. */
export type RequestResetCode = (request: ResetCodeRequest) => Promise<Result<ResetCodeRequested, TooManyAttempts>>
/** Confirms the code of the reset of the cookie. No reset at all is answered like a wrong code, as the contract says. */
export type ConfirmResetCode = (confirmation: ResetCodeConfirmation) => Promise<Result<void, ResetCodeRefusal>>
/** Sets the new password of a confirmed reset and ends every session of the account. It does not sign the person in. */
export type SetNewPassword = (choice: NewPasswordChoice) => Promise<Result<void, NewPasswordRefusal | UnacceptablePassword>>
