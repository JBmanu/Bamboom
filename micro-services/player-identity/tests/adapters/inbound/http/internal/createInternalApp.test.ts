import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createInternalApp } from '../../../../../src/adapters/inbound/http/internal/createInternalApp.ts'
import type { AttemptRule } from '../../../../../src/domain/attempt-limits/attemptWindow.ts'
import { openSession } from '../../../../../src/domain/session/session.ts'
import { durationOfMinutes, instantAt } from '../../../../../src/domain/shared/time.ts'
import { createAccountTestBed, START, storeAdasAccount } from '../../../../support/accountTestBed.ts'
import { IDENTITY_PATHS, PROBLEM_CONTENT_TYPE, SESSION_COOKIE_NAME } from '../../../../support/contractValues.ts'
import { expectedProblem } from '../../../../support/expectedProblems.ts'
import { fakeSessionToken } from '../../../../support/fakeTechnicalPorts.ts'
import { MINUTE, SECOND } from '../../../../support/timeUnits.ts'
import { createIdentityRoutesOnTestBed, createTestIdentityApp } from '../createTestIdentityApp.ts'

/** Written from the internal contract, never imported from `src`. */
const CURRENT_PLAYER_PATH = '/internal/current-player'
const adasToken = fakeSessionToken(1)
const HIGH_CEILING: AttemptRule = { limit: 1000, windowLength: durationOfMinutes(1) }

/** The internal app on the account test bed, which checks every answer against the internal contract. */
function createInternalAppOnTestBed({ requestsPerCaller = HIGH_CEILING, testBed = createAccountTestBed() } = {}) {
    const logger = pino({ level: 'silent' })
    const app = createInternalApp({ logger, identifyCurrentPlayer: testBed.identifyCurrentPlayer, requestsPerCaller, checksResponsesAgainstContract: true })
    return { app, testBed }
}

async function signInAda(testBed: ReturnType<typeof createAccountTestBed>) {
    const account = await storeAdasAccount(testBed)
    await testBed.sessions.saveSession(openSession({ tokenHash: testBed.sessionTokenHasher.hashSessionToken(adasToken), accountId: account.id, now: instantAt(START) }))
}

describe('GET /internal/current-player', () => {
    it('given the cookie of an open session, when the gateway asks who owns it, then the answer is the id of the player', async () => {
        const { app, testBed } = createInternalAppOnTestBed()
        await signInAda(testBed)

        const response = await request(app).get(CURRENT_PLAYER_PATH).set('Cookie', `${SESSION_COOKIE_NAME}=${adasToken}`)

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ playerId: 'account-of-ada' })
        expect(response.headers['cache-control']).toBe('no-store')
    })

    it.each([
        ['no cookie', undefined],
        ['the token of no session', `${SESSION_COOKIE_NAME}=${fakeSessionToken(2)}`],
        ['a cookie that is not a token', `${SESSION_COOKIE_NAME}=not-a-token`],
    ])('given %s, when the gateway asks who owns it, then the answer is 401 session-expired', async (_case, cookie) => {
        const { app, testBed } = createInternalAppOnTestBed()
        await signInAda(testBed)
        const asking = request(app).get(CURRENT_PLAYER_PATH)
        if (cookie !== undefined) asking.set('Cookie', cookie)

        const response = await asking

        expect(response.status).toBe(401)
        expect(response.headers['content-type']).toBe(PROBLEM_CONTENT_TYPE)
        expect(response.body).toEqual(expectedProblem('session-expired'))
    })

    it('given a database that fails, when the gateway asks, then the answer is 500 server-failure', async () => {
        const failingTestBed = { ...createAccountTestBed(), identifyCurrentPlayer: () => Promise.reject(new Error('the database is gone')) }
        const app = createInternalApp({
            logger: pino({ level: 'silent' }),
            identifyCurrentPlayer: failingTestBed.identifyCurrentPlayer,
            requestsPerCaller: HIGH_CEILING,
            checksResponsesAgainstContract: true,
        })

        const response = await request(app).get(CURRENT_PLAYER_PATH)

        expect(response.status).toBe(500)
        expect(response.body).toEqual(expectedProblem('server-failure'))
    })

    it('given a caller that used its requests, when it asks once more, then the answer is too-many-attempts with the wait of the window', async () => {
        const { app } = createInternalAppOnTestBed({ requestsPerCaller: { limit: 2, windowLength: durationOfMinutes(1) } })
        await request(app).get(CURRENT_PLAYER_PATH)
        await request(app).get(CURRENT_PLAYER_PATH)

        const response = await request(app).get(CURRENT_PLAYER_PATH)

        expect(response.status).toBe(429)
        expect(response.body).toEqual(expectedProblem('too-many-attempts'))
        expect(response.headers['retry-after']).toBe(String(MINUTE / SECOND))
    })
})

describe('the two apps kept apart', () => {
    it('given the internal app, when a route of the public contract is asked, then it is not found', async () => {
        const { app, testBed } = createInternalAppOnTestBed()
        await signInAda(testBed)

        const response = await request(app).get(IDENTITY_PATHS.session).set('Cookie', `${SESSION_COOKIE_NAME}=${adasToken}`)

        expect(response.status).toBe(404)
    })

    it('given the public app, when the internal route is asked, then it is not found', async () => {
        const testBed = createAccountTestBed()
        await signInAda(testBed)
        const { app } = createTestIdentityApp(createIdentityRoutesOnTestBed(testBed))

        const response = await request(app).get(CURRENT_PLAYER_PATH).set('Cookie', `${SESSION_COOKIE_NAME}=${adasToken}`)

        expect(response.status).toBe(404)
    })

    it('given the internal app, when its health is asked, then it is up', async () => {
        const { app } = createInternalAppOnTestBed()

        expect((await request(app).get('/health')).body).toEqual({ status: 'up' })
    })
})
