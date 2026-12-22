import { describe, expect, it } from 'vitest'
import { type AccountId, accountIdFrom } from '../../../src/domain/account/account.ts'
import { openSession } from '../../../src/domain/session/session.ts'
import type { SessionToken } from '../../../src/domain/session/sessionToken.ts'
import { instantAt } from '../../../src/domain/shared/time.ts'
import { createAccountTestBed, START, storeAdasAccount } from '../../support/accountTestBed.ts'
import { fakeSessionToken } from '../../support/fakeTechnicalPorts.ts'
import { ADA_AS_PLAYER } from '../../support/testIdentities.ts'
import { DAY } from '../../support/timeUnits.ts'

const adasToken = fakeSessionToken(1)
const adasOtherDeviceToken = fakeSessionToken(2)
const unknownToken = fakeSessionToken(3)

type TestBed = ReturnType<typeof createAccountTestBed>

/** A session for `token`, stored directly: these tests do not depend on logging in. */
async function storeSession(testBed: TestBed, token: SessionToken, accountId: AccountId) {
    await testBed.sessions.saveSession(openSession({ tokenHash: testBed.sessionTokenHasher.hashSessionToken(token), accountId, now: instantAt(START) }))
}

/** Ada's account with an open session for `adasToken`. */
async function signInAda() {
    const testBed = createAccountTestBed()
    const account = await storeAdasAccount(testBed)
    await storeSession(testBed, adasToken, account.id)
    return testBed
}

describe('fetchCurrentPlayer', () => {
    it('given no session cookie, when the player is fetched, then nobody is signed in', async () => {
        const testBed = await signInAda()

        expect(await testBed.fetchCurrentPlayer(undefined)).toBeUndefined()
    })

    it('given the token of an open session, when the player is fetched, then it is the owner of the session', async () => {
        const testBed = await signInAda()

        expect(await testBed.fetchCurrentPlayer(adasToken)).toEqual(ADA_AS_PLAYER)
    })

    it('given a token no session has, when the player is fetched, then nobody is signed in', async () => {
        const testBed = await signInAda()

        expect(await testBed.fetchCurrentPlayer(unknownToken)).toBeUndefined()
    })

    it('given an open session, one millisecond before it ends, then its owner is still signed in', async () => {
        const testBed = await signInAda()
        testBed.clock.moveTo(START + 7 * DAY - 1)

        expect(await testBed.fetchCurrentPlayer(adasToken)).toBeDefined()
    })

    it('given a session that has just ended but is still stored, when the player is fetched, then nobody is signed in', async () => {
        const testBed = await signInAda()
        testBed.clock.moveTo(START + 7 * DAY)

        expect(await testBed.fetchCurrentPlayer(adasToken)).toBeUndefined()
    })

    it('given a session whose account no longer exists, when the player is fetched, then nobody is signed in', async () => {
        const testBed = createAccountTestBed()
        await storeSession(testBed, adasToken, accountIdFrom('deleted-account'))

        expect(await testBed.fetchCurrentPlayer(adasToken)).toBeUndefined()
    })
})

describe('identifyCurrentPlayer', () => {
    it('given the token of an open session, when the player is identified, then the answer is the id of its account', async () => {
        const testBed = await signInAda()

        expect(await testBed.identifyCurrentPlayer(adasToken)).toBe('account-of-ada')
    })

    it('given a session that has just ended, when the player is identified, then nobody is', async () => {
        const testBed = await signInAda()
        testBed.clock.moveTo(START + 7 * DAY)

        expect(await testBed.identifyCurrentPlayer(adasToken)).toBeUndefined()
    })
})

describe('logOut', () => {
    it('given an open session, when its owner logs out, then the session is gone', async () => {
        const testBed = await signInAda()
        await testBed.logOut(adasToken)

        expect(await testBed.sessions.findSessionByTokenHash(testBed.sessionTokenHasher.hashSessionToken(adasToken))).toBeUndefined()
    })

    it('given two sessions of one player, when one is closed, then the other stays open', async () => {
        const testBed = await signInAda()
        await storeSession(testBed, adasOtherDeviceToken, accountIdFrom('account-of-ada'))
        await testBed.logOut(adasToken)

        expect(await testBed.sessions.findSessionByTokenHash(testBed.sessionTokenHasher.hashSessionToken(adasOtherDeviceToken))).toBeDefined()
    })

    it('given no session cookie, or a token no session has, when someone logs out, then it is not a failure', async () => {
        const testBed = await signInAda()

        await expect(testBed.logOut(undefined)).resolves.toBeUndefined()
        await expect(testBed.logOut(unknownToken)).resolves.toBeUndefined()
    })
})
