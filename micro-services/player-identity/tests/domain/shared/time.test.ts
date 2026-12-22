import { describe, expect, expectTypeOf, it } from 'vitest'
import { addDuration, type Duration, durationOfDays, durationOfMinutes, durationOfSeconds, type Instant, instantAt } from '../../../src/domain/shared/time.ts'

describe('time', () => {
    it('given a number of seconds, when it becomes a duration, then it counts milliseconds', () => {
        expect(durationOfSeconds(60)).toBe(60_000)
    })

    it('given a number of minutes, when it becomes a duration, then it counts milliseconds', () => {
        expect(durationOfMinutes(15)).toBe(900_000)
    })

    it('given a number of days, when it becomes a duration, then it counts milliseconds', () => {
        expect(durationOfDays(7)).toBe(604_800_000)
    })

    it('given an instant and a duration, when the duration is added, then the instant is that much later', () => {
        expect(addDuration(instantAt(1_000), durationOfMinutes(1))).toBe(instantAt(61_000))
    })

    it('given an instant and a duration, then the compiler never takes one for the other', () => {
        expectTypeOf<Instant>().not.toExtend<Duration>()
        expectTypeOf<Duration>().not.toExtend<Instant>()
        expectTypeOf<number>().not.toExtend<Instant>()
        expectTypeOf(addDuration).parameter(1).toEqualTypeOf<Duration>()
        expectTypeOf(addDuration).returns.toEqualTypeOf<Instant>()
    })
})
