import type { ResetTokenHasher } from '../../../application/ports/outbound/technicalPorts.ts'
import { resetTokenHashFrom } from '../../../domain/password-reset/resetToken.ts'
import { sha256HexOf } from './sha256Hex.ts'

/** Like the session token: 256 random bits need no slow hash. */
export const sha256ResetTokenHasher: ResetTokenHasher = {
    hashResetToken: (token) => resetTokenHashFrom(sha256HexOf(token)),
}
