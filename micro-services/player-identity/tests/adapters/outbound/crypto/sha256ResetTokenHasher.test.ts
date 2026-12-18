import { describe, expect, it } from 'vitest'
import { sha256ResetTokenHasher } from '../../../../src/adapters/outbound/crypto/sha256ResetTokenHasher.ts'
import { type ResetToken, readResetToken } from '../../../../src/domain/password-reset/resetToken.ts'

function resetTokenOf(rawToken: string): ResetToken {
    const token = readResetToken(rawToken)
    if (!token.ok) throw new Error(`${rawToken} should be a reset token`)
    return token.value
}

const TOKEN = resetTokenOf('UmVzZXQtdG9rZW4tZm9yLXRoZS1wYXNzd29yZC1yZXM')
/** Computed outside the service (Python `hashlib.sha256`), so the test does not trust the code it checks. */
const SHA_256_OF_TOKEN = '9ae59e919c3fb1506fd48d6b8f9c2d44fd8fbfc14ef5ff1bb39169d37a820be9'

describe('the SHA-256 reset token hasher', () => {
    it('given a reset token, when it is hashed, then the hash is its SHA-256 in hexadecimal, so the reset is found again', () => {
        expect(sha256ResetTokenHasher.hashResetToken(TOKEN)).toBe(SHA_256_OF_TOKEN)
    })
})
