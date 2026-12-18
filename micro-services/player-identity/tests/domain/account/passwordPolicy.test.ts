import { describe, expect, it } from 'vitest'
import { checkPasswordAcceptable } from '../../../src/domain/account/passwordPolicy.ts'
import { fail, succeed } from '../../../src/domain/shared/errors/result.ts'
import { validEmail, validNewPassword, validUsername } from '../../support/accountValues.ts'

const passwordTooCommon = fail({ code: 'password-too-common' })

/** A player whose nickname and email no example password contains by chance. */
const grace = { username: validUsername('Grace_99'), email: validEmail('grace.hopper@example.com') }

describe('checkPasswordAcceptable', () => {
    it('given a password that is not common and says nothing about its owner, when it is checked, then it is accepted as it is', () => {
        const password = validNewPassword('correct horse battery')

        expect(checkPasswordAcceptable(password, grace)).toEqual(succeed(password))
    })

    it.each(['password', '12345678', 'qwerty123', 'iloveyou'])('given the common password %j, when it is checked, then it is too common', (commonPassword) => {
        expect(checkPasswordAcceptable(validNewPassword(commonPassword), grace)).toEqual(passwordTooCommon)
    })

    it('given a common password written in capitals, when it is checked, then it is too common all the same', () => {
        expect(checkPasswordAcceptable(validNewPassword('PassWord1'), grace)).toEqual(passwordTooCommon)
    })

    it('given a password that contains the nickname in other letter case, when it is checked, then it is too common', () => {
        expect(checkPasswordAcceptable(validNewPassword('my-GRACE_99-horse'), grace)).toEqual(passwordTooCommon)
    })

    it('given a password that contains only a part of the nickname, when it is checked, then it is accepted', () => {
        const password = validNewPassword('grace under fire')

        expect(checkPasswordAcceptable(password, grace)).toEqual(succeed(password))
    })

    it('given a password that contains the name before the @ of the email, when it is checked, then it is too common', () => {
        expect(checkPasswordAcceptable(validNewPassword('Grace.Hopper forever'), grace)).toEqual(passwordTooCommon)
    })

    it.each(['bamboom forever', 'I LOVE BAMBOOM', 'my-BamBoom-panda'])(
        'given %j, with the name of the service, when it is checked, then it is too common',
        (passwordWithTheService) => {
            expect(checkPasswordAcceptable(validNewPassword(passwordWithTheService), grace)).toEqual(passwordTooCommon)
        },
    )

    it('given a nickname of 3 characters, the shortest one, when a password contains it, then it is too common', () => {
        const ada = { username: validUsername('ada'), email: validEmail('countess@example.com') }

        expect(checkPasswordAcceptable(validNewPassword('adamantine horse'), ada)).toEqual(passwordTooCommon)
    })

    it('given a name before the @ of 3 characters, when a password contains it, then it is too common', () => {
        const owner = { username: validUsername('Countess'), email: validEmail('ada@example.com') }

        expect(checkPasswordAcceptable(validNewPassword('adamantine horse'), owner)).toEqual(passwordTooCommon)
    })

    it('given a name before the @ of 2 characters, when a password contains it, then it is accepted: so short a word is not a hint', () => {
        const owner = { username: validUsername('Countess'), email: validEmail('al@example.com') }
        const password = validNewPassword('always sunny 9')

        expect(checkPasswordAcceptable(password, owner)).toEqual(succeed(password))
    })
})
