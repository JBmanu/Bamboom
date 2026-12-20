import { describe, expect, it } from 'vitest'

import { randomIdentifierGenerator, randomSecretGenerator, systemClock } from '../../../../src/adapters/outbound/system/systemAdapters.ts'

const UUID_VERSION_4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const RANDOM_TOKEN_BYTES = 32

describe('the system clock', () => {
    it('given the time of the computer, when the clock is read, then it gives the current milliseconds since 1970', () => {
        const before = Date.now()
        const now = systemClock.now()

        expect(now).toBeGreaterThanOrEqual(before)
        expect(now).toBeLessThanOrEqual(Date.now())
    })
})

describe('the random secret generator', () => {
    it('given a new session, when its token is generated, then it holds 32 random bytes in base64url', () => {
        const token = randomSecretGenerator.generateSessionToken()

        expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
        expect(Buffer.from(token, 'base64url')).toHaveLength(RANDOM_TOKEN_BYTES)
    })

    it('given many new sessions, when their tokens are generated, then no two are the same', () => {
        const tokens = Array.from({ length: 1_000 }, () => randomSecretGenerator.generateSessionToken())

        expect(new Set(tokens).size).toBe(tokens.length)
    })
})

describe('the random secret generator for the password reset', () => {
    it('given a new reset, when its cookie token is generated, then it holds 32 random bytes in base64url, never twice the same', () => {
        const tokens = Array.from({ length: 1_000 }, () => randomSecretGenerator.generateResetToken())

        expect(tokens.every((token) => Buffer.from(token, 'base64url').length === RANDOM_TOKEN_BYTES)).toBe(true)
        expect(new Set(tokens).size).toBe(tokens.length)
    })

    it('given many reset codes, when they are generated, then each has six digits and the small numbers keep their leading zeros', () => {
        const codes = Array.from({ length: 10_000 }, () => randomSecretGenerator.generateResetCode())

        expect(codes.every((code) => /^[0-9]{6}$/.test(code))).toBe(true)
        expect(codes.some((code) => code.startsWith('0'))).toBe(true)
        expect(new Set(codes).size).toBeGreaterThan(9_900)
    })
})

describe('the random identifier generator', () => {
    it('given new accounts, when their ids are generated, then each is a random UUID and no two are the same', () => {
        const accountIds = Array.from({ length: 1_000 }, () => randomIdentifierGenerator.generateAccountId())

        expect(accountIds.every((accountId) => UUID_VERSION_4.test(accountId))).toBe(true)
        expect(new Set(accountIds).size).toBe(accountIds.length)
    })
})
