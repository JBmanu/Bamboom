import { describe, expect, expectTypeOf, it } from 'vitest'
import { fail, type Result, succeed } from '../../../../src/domain/shared/errors/result.ts'

describe('Result', () => {
    it('given a value, when the operation succeeds, then the result is ok and carries the value', () => {
        const value = 'username'
        expect(succeed(value)).toEqual({ ok: true, value })
    })

    it('given a failure, when the operation fails, then the result is not ok and carries the failure', () => {
        const failure = { code: 'invalid-credentials' }
        expect(fail(failure)).toEqual({ ok: false, failure })
    })

    it('given a result, when ok is checked, then only the side it names can be read', () => {
        const result = succeed(3) as Result<number, string>
        if (result.ok) expectTypeOf(result.value).toEqualTypeOf<number>()
        else expectTypeOf(result.failure).toEqualTypeOf<string>()
    })

    it('given a success and a failure, when they are used as a Result, then they fit any failure and any value', () => {
        const value = 1
        const failure = 'x'
        expectTypeOf(succeed(value)).toExtend<Result<number, string>>()
        expectTypeOf(fail(failure)).toExtend<Result<number, string>>()
        expectTypeOf(succeed(value)).toExtend<Result<number, never>>()
        expectTypeOf(fail(failure)).toExtend<Result<never, string>>()
    })
})
