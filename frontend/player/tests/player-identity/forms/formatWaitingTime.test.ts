import { describe, expect, it } from 'vitest'
import { formatWaitingTime } from '../../../src/player-identity/forms/formatWaitingTime.ts'

describe('formatWaitingTime', () => {
    it.each([
        [0, '0:00'],
        [5, '0:05'],
        [59, '0:59'],
        [60, '1:00'],
        [61, '1:01'],
        [900, '15:00'],
        [3_600, '60:00']
    ])('given %i seconds, when they are shown, then they read %s', (totalSeconds, shownWait) => {
        expect(formatWaitingTime(totalSeconds)).toBe(shownWait)
    })
})
