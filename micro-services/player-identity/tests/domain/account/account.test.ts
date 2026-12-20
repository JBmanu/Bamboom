import { describe, expect, it } from 'vitest'
import { accountIdFrom, passwordHashFrom, registerAccount, toPlayer } from '../../../src/domain/account/account.ts'
import { instantAt } from '../../../src/domain/shared/time.ts'
import { ADA, ADA_AS_PLAYER } from '../../support/testIdentities.ts'
import { validEmail, validUsername } from '../../support/validValues.ts'

const registration = {
    id: accountIdFrom('5f0c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f'),
    email: validEmail(ADA.email),
    username: validUsername(ADA.username),
    passwordHash: passwordHashFrom('$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA'),
    now: instantAt(1_000),
}

describe('Account', () => {
    it('given the values of a registration, when the account is registered, then it keeps them and the moment it was registered', () => {
        expect(registerAccount(registration)).toEqual({
            id: registration.id,
            email: registration.email,
            username: registration.username,
            passwordHash: registration.passwordHash,
            registeredAt: registration.now,
        })
    })

    it('given an account, when it is shown as a player, then only the nickname and the email leave the service, never the hash', () => {
        expect(toPlayer(registerAccount(registration))).toEqual(ADA_AS_PLAYER)
    })
})
