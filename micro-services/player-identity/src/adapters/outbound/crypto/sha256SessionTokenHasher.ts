import type { SessionTokenHasher } from '../../../application/ports/outbound/technicalPorts.ts'
import { sessionTokenHashFrom } from '../../../domain/session/sessionToken.ts'
import { sha256HexOf } from './sha256Hex.ts'

/** A plain SHA-256 is enough: the token is 256 random bits, so there is nothing to guess and no need for a slow hash. */
export const sha256SessionTokenHasher: SessionTokenHasher = {
    hashSessionToken: (token) => sessionTokenHashFrom(sha256HexOf(token)),
}
