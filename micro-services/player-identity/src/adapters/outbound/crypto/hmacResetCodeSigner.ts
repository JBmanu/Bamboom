import { createHmac, timingSafeEqual } from 'node:crypto'
import type { ResetCodeSigner } from '../../../application/ports/outbound/technicalPorts.ts'
import { resetCodeHashFrom } from '../../../domain/password-reset/resetCode.ts'

/**
 * HMAC-SHA-256 with a secret of the service (D7): a code has only a million values, so a plain hash would be reversed
 * in a moment; without the secret, a stolen database is not enough. A code lives 10 minutes, so no slow hash is needed.
 */
export function createHmacResetCodeSigner(secret: string): ResetCodeSigner {
    const signatureOf = (code: string) => createHmac('sha256', secret).update(code).digest()
    return {
        signResetCode: (code) => resetCodeHashFrom(signatureOf(code).toString('hex')),
        resetCodeMatches: (code, codeHash) => {
            const storedSignature = Buffer.from(codeHash, 'hex')
            const typedSignature = signatureOf(code)
            return storedSignature.length === typedSignature.length && timingSafeEqual(storedSignature, typedSignature)
        },
    }
}
