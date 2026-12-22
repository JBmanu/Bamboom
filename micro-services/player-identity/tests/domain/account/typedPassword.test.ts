import { describe, expect, it } from 'vitest'
import { createTypedPassword } from '../../../src/domain/account/typedPassword.ts'
import { fail, succeed } from '../../../src/domain/shared/errors/result.ts'

describe('TypedPassword', () => {
    it('given an empty password, when it is typed at the log-in, then it is required', () => {
        expect(createTypedPassword('')).toEqual(fail('required'))
    })

    it('given a password shorter than the rules for new ones, when it is typed at the log-in, then it is accepted as typed', () => {
        expect(createTypedPassword('short')).toEqual(succeed('short'))
    })

    it('given only spaces, when they are typed at the log-in, then they are kept', () => {
        expect(createTypedPassword('   ')).toEqual(succeed('   '))
    })

    it('given a password typed with a ligature, when it is created, then it is kept exactly as typed', () => {
        expect(createTypedPassword('ﬁrst-horse-9')).toEqual(succeed('ﬁrst-horse-9'))
    })
})
