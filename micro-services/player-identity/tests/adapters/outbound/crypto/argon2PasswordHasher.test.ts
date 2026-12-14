import { describe, expect, it } from 'vitest'
import { argon2PasswordHasher, createDecoyPasswordHash } from '../../../../src/adapters/outbound/crypto/argon2PasswordHasher.ts'
import { createTypedPassword, type TypedPassword } from '../../../../src/domain/account/typedPassword.ts'
import { validNewPassword } from '../../../support/accountValues.ts'

function typedPasswordOf(rawPassword: string): TypedPassword {
    const password = createTypedPassword(rawPassword)
    if (!password.ok) throw new Error(`${rawPassword} should be a typed password`)
    return password.value
}

/** Argon2id, version 19, 19 MiB, 2 passes, 1 thread: the minimum of OWASP, read from the hash itself. */
const OWASP_MINIMUM_PREFIX = '$argon2id$v=19$m=19456,t=2,p=1$'

describe('the Argon2id password hasher', () => {
    const chosenPassword = validNewPassword('correct horse battery')

    it('given a new password, when it is hashed, then the hash says Argon2id with the minimum settings of OWASP', async () => {
        expect(await argon2PasswordHasher.hashPassword(chosenPassword)).toMatch(new RegExp(`^${OWASP_MINIMUM_PREFIX.replaceAll('$', '\\$')}`))
    })

    it('given the hash of a password, when the same password is typed, then it is verified', async () => {
        const passwordHash = await argon2PasswordHasher.hashPassword(chosenPassword)

        expect(await argon2PasswordHasher.verifyPassword(typedPasswordOf('correct horse battery'), passwordHash)).toBe(true)
    })

    it('given the hash of a password, when another password is typed, then it is not verified', async () => {
        const passwordHash = await argon2PasswordHasher.hashPassword(chosenPassword)

        expect(await argon2PasswordHasher.verifyPassword(typedPasswordOf('Correct horse battery'), passwordHash)).toBe(false)
    })

    it('given the same password hashed twice, then the two hashes differ, because each has its own salt', async () => {
        const firstHash = await argon2PasswordHasher.hashPassword(chosenPassword)
        const secondHash = await argon2PasswordHasher.hashPassword(chosenPassword)

        expect(firstHash).not.toBe(secondHash)
        expect(await argon2PasswordHasher.verifyPassword(typedPasswordOf('correct horse battery'), secondHash)).toBe(true)
    })

    it('given the decoy hash, then it has the same settings as a real hash, so checking it takes as long', async () => {
        expect(await createDecoyPasswordHash()).toMatch(new RegExp(`^${OWASP_MINIMUM_PREFIX.replaceAll('$', '\\$')}`))
    })

    it('given two starts of the service, then each has its own decoy hash, of a password nobody knows', async () => {
        expect(await createDecoyPasswordHash()).not.toBe(await createDecoyPasswordHash())
    })
})
