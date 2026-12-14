import { hash, verify } from '@node-rs/argon2'
import type { PasswordHasher } from '../../../application/ports/outbound/technicalPorts.ts'
import { passwordHashFrom } from '../../../domain/account/account.ts'

/**
 * The minimum of OWASP for Argon2id: 19 MiB, 2 passes, 1 thread. Written out, so a new default of the library never
 * weakens the hashes. The algorithm is the library default, Argon2id: a test checks it in every hash.
 */
const OWASP_MINIMUM = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const

/** Each hash carries its salt and settings (PHC string), so old hashes stay verifiable if the settings grow. */
export const argon2PasswordHasher: PasswordHasher = {
    hashPassword: async (password) => passwordHashFrom(await hash(password, OWASP_MINIMUM)),
    verifyPassword: (password, passwordHash) => verify(passwordHash, password),
}
