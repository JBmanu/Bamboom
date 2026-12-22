import { describe, expect, it } from 'vitest'
import { createNewPassword } from '../../../src/domain/account/newPassword.ts'
import { fail, succeed } from '../../../src/domain/shared/errors/result.ts'

describe('NewPassword', () => {
    it.each(['a'.repeat(8), 'a'.repeat(128)])('given %j, at a length limit, when it is chosen, then it is accepted', (passwordAtALimit) => {
        expect(createNewPassword(passwordAtALimit)).toEqual(succeed(passwordAtALimit))
    })

    it('given 7 characters, when a password is chosen, then it is too short', () => {
        expect(createNewPassword('a'.repeat(7))).toEqual(fail('password-too-short'))
    })

    it('given 129 characters, when a password is chosen, then it is too long', () => {
        expect(createNewPassword('a'.repeat(129))).toEqual(fail('password-too-long'))
    })

    it('given four emoji, 8 UTF-16 units, when a password is chosen, then they count as four characters and it is too short', () => {
        expect(createNewPassword('🐼🐼🐼🐼')).toEqual(fail('password-too-short'))
    })

    it('given spaces around and inside, when a password is chosen, then they are kept', () => {
        expect(createNewPassword(' long enough ')).toEqual(succeed(' long enough '))
    })

    it('given compatibility characters, when a password is chosen, then it is kept exactly as typed', () => {
        expect(createNewPassword('ﬁrst Ｈorse 9')).toEqual(succeed('ﬁrst Ｈorse 9'))
    })
})
