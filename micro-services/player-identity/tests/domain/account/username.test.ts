import { describe, expect, expectTypeOf, it } from 'vitest'
import { createUsername, type Username, type UsernameKey, usernameKeyOf } from '../../../src/domain/account/username.ts'
import { fail, succeed } from '../../../src/domain/shared/errors/result.ts'

/** Unwraps a username the test knows to be valid. */
function validUsername(rawUsername: string): Username {
    const username = createUsername(rawUsername)
    if (!username.ok) throw new Error(`${rawUsername} should be a valid username`)
    return username.value
}

describe('Username', () => {
    it('given a username with capitals, when it is created, then it keeps the letter case typed', () => {
        expect(createUsername('Ada_Lovelace')).toEqual(succeed('Ada_Lovelace'))
    })

    it('given spaces around a username, when it is created, then they are removed', () => {
        expect(createUsername('  ada_99 ')).toEqual(succeed('ada_99'))
    })

    it.each(['ada', 'a'.repeat(20)])('given %j, at a length limit, when it is created, then it is accepted', (usernameAtALimit) => {
        expect(createUsername(usernameAtALimit)).toEqual(succeed(usernameAtALimit))
    })

    it('given 2 characters, when a username is created, then it is too short', () => {
        expect(createUsername('ad')).toEqual(fail('username-too-short'))
    })

    it('given 21 characters, when a username is created, then it is too long', () => {
        expect(createUsername('a'.repeat(21))).toEqual(fail('username-too-long'))
    })

    it.each(['ada!', 'ada lovelace', 'adà', 'ada-99'])('given %j, when it is created, then its characters are refused', (usernameWithOtherCharacters) => {
        expect(createUsername(usernameWithOtherCharacters)).toEqual(fail('username-characters'))
    })

    it('given a username too short and with other characters, when it is created, then only the length is reported, as in the contract', () => {
        expect(createUsername('a!')).toEqual(fail('username-too-short'))
    })

    it('given two emoji, when a username is created, then they count as two characters, as in the contract', () => {
        expect(createUsername('🐼🐼')).toEqual(fail('username-too-short'))
    })

    it('given two usernames that differ only by letter case, when their keys are taken, then the keys are equal and in lower case', () => {
        expect(usernameKeyOf(validUsername('Ada_99'))).toBe('ada_99')
        expect(usernameKeyOf(validUsername('ADA_99'))).toBe(usernameKeyOf(validUsername('ada_99')))
    })

    it('given a username, then the compiler tells it apart from its key and from a plain string', () => {
        expectTypeOf<Username>().not.toExtend<UsernameKey>()
        expectTypeOf<string>().not.toExtend<Username>()
    })

    it('given the key of a username, then the compiler only takes a Username already created, never a plain string', () => {
        expectTypeOf(usernameKeyOf).parameter(0).toEqualTypeOf<Username>()
        expectTypeOf(usernameKeyOf).returns.toEqualTypeOf<UsernameKey>()
    })
})
