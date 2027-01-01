import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeWaitEnd } from '../../../../src/player-identity/api/http/computeWaitEnd.ts'

const RECEIVED_AT = Date.UTC(2026, 11, 2, 12, 0, 0)
const ONE_YEAR_IN_SECONDS = 31_536_000

describe('computeWaitEnd', () => {
    it('given a Retry-After header of 120, when the wait end is computed, then it is two minutes after the answer arrived', () => {
        expect(computeWaitEnd('120', RECEIVED_AT)).toBe(RECEIVED_AT + 120_000)
    })

    it('given any whole number of seconds from 1, written as a header or as a number, when the wait end is computed, then it is that many seconds after the answer arrived', async () => {
        await fc.assert(
            fc.property(fc.integer({ min: 1, max: ONE_YEAR_IN_SECONDS }), (seconds) => {
                const expectedWaitEnd = RECEIVED_AT + seconds * 1000

                expect(computeWaitEnd(String(seconds), RECEIVED_AT)).toBe(expectedWaitEnd)
                expect(computeWaitEnd(seconds, RECEIVED_AT)).toBe(expectedWaitEnd)
            })
        )
    })

    it.each([null, '', '0', '-5', '1.5', ' 60', 'soon', 'Wed, 02 Dec 2026 12:02:00 GMT', '9007199254740993'])(
        'given the header %j, when the wait end is computed, then there is none',
        (header) => {
            expect(computeWaitEnd(header, RECEIVED_AT)).toBeUndefined()
        }
    )

    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
        'given %j seconds in a body, when the wait end is computed, then there is none',
        (seconds) => {
            expect(computeWaitEnd(seconds, RECEIVED_AT)).toBeUndefined()
        }
    )
})
