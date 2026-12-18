import { describe, expect, it } from 'vitest'
import { accountIdFrom } from '../../../src/domain/account/account.ts'
import { isSessionActive, openSession } from '../../../src/domain/session/session.ts'
import { sessionTokenHashFrom } from '../../../src/domain/session/sessionToken.ts'
import { instantAt } from '../../../src/domain/shared/time.ts'
import { DAY } from '../../support/timeUnits.ts'

const SEVEN_DAYS = 7 * DAY
const openedAt = instantAt(1_000)
const session = openSession({ tokenHash: sessionTokenHashFrom('hash-of-the-token'), accountId: accountIdFrom('account-1'), now: openedAt })

describe('Session', () => {
    it('given a new session, then it ends seven days after it was opened, whatever happens in between', () => {
        expect(session).toEqual({
            tokenHash: 'hash-of-the-token',
            accountId: 'account-1',
            expiresAt: instantAt(1_000 + SEVEN_DAYS),
        })
    })

    it('given a session, one millisecond before it ends, then it is still active', () => {
        expect(isSessionActive(session, instantAt(session.expiresAt - 1))).toBe(true)
    })

    it('given a session, at the very moment it ends, then it is no longer active', () => {
        expect(isSessionActive(session, session.expiresAt)).toBe(false)
    })

    it('given a session, after it ended, then it is no longer active, even if the database still holds it', () => {
        expect(isSessionActive(session, instantAt(session.expiresAt + 60_000))).toBe(false)
    })
})
