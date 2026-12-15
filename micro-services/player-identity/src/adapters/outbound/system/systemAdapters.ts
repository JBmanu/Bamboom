import { randomBytes, randomUUID } from 'node:crypto'
import type { Clock, IdentifierGenerator, SecretGenerator } from '../../../application/ports/outbound/technicalPorts.ts'
import { accountIdFrom } from '../../../domain/account/account.ts'
import { readSessionToken } from '../../../domain/session/sessionToken.ts'
import { instantAt } from '../../../domain/shared/time.ts'

export const systemClock: Clock = { now: () => instantAt(Date.now()) }

/** 256 bits: far beyond what anyone can guess, as OWASP asks for session identifiers (at least 64). */
const SESSION_TOKEN_BYTES = 32

export const randomSecretGenerator: SecretGenerator = {
    generateSessionToken: () => {
        const token = readSessionToken(randomBytes(SESSION_TOKEN_BYTES).toString('base64url'))
        if (!token.ok) throw new Error('32 random bytes in base64url always make a session token')
        return token.value
    },
}

export const randomIdentifierGenerator: IdentifierGenerator = { generateAccountId: () => accountIdFrom(randomUUID()) }
