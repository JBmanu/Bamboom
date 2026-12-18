import type { EmailAddress } from '../account/emailAddress.ts'
import type { PasswordReset } from './passwordReset.ts'
import type { ResetTokenHash } from './resetToken.ts'

/** Where the resets in progress are kept: one for each email, found by the email or by the hash of its cookie token. */
export type PasswordResetRepository = Readonly<{
    savePasswordReset: (reset: PasswordReset) => Promise<void>
    findPasswordResetByEmail: (email: EmailAddress) => Promise<PasswordReset | undefined>
    /** May give a reset whose code or proof has just expired: the caller checks with the rules of the domain. */
    findPasswordResetByTokenHash: (tokenHash: ResetTokenHash) => Promise<PasswordReset | undefined>
    deletePasswordReset: (email: EmailAddress) => Promise<void>
}>
