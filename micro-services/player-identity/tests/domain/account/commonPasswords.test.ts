import { describe, expect, it } from 'vitest'
import { commonPasswords } from '../../../src/domain/account/commonPasswords.ts'

/** The common passwords of the fake adapter of the player: the contract suite expects the service to refuse them too. */
const COMMON_PASSWORDS_OF_THE_PLAYER = ['password', '12345678', '123456789', 'qwerty123', 'password1', 'iloveyou']

describe('the list of common passwords', () => {
    it('given the list, then it holds 10,000 passwords', () => {
        expect(commonPasswords.size).toBe(10_000)
    })

    it('given the list, then every password is in lower case, as passwords are compared', () => {
        expect([...commonPasswords].filter((commonPassword) => commonPassword !== commonPassword.toLowerCase())).toEqual([])
    })

    it('given the list, then every password could be chosen: from 8 to 128 characters', () => {
        const lengthOf = (text: string) => [...text].length
        expect([...commonPasswords].filter((commonPassword) => lengthOf(commonPassword) < 8 || lengthOf(commonPassword) > 128)).toEqual([])
    })

    it('given the common passwords of the player, then the service refuses them too', () => {
        expect(COMMON_PASSWORDS_OF_THE_PLAYER.filter((commonPassword) => !commonPasswords.has(commonPassword))).toEqual([])
    })
})
