import { createHash } from 'node:crypto'
import type { SessionTokenHasher } from '../../../application/ports/outbound/technicalPorts.ts'
import { sessionTokenHashFrom } from '../../../domain/session/sessionToken.ts'

/** A plain SHA-256 is enough: the token is 256 random bits, so there is nothing to guess and no need for a slow hash. */
export const sha256SessionTokenHasher: SessionTokenHasher = {
    hashSessionToken: (token) => sessionTokenHashFrom(createHash('sha256').update(token).digest('hex')),
}
