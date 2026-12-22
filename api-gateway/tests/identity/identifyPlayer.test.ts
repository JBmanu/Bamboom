import express, { type Request, type Response } from 'express'
import request from 'supertest'
import { afterEach, describe, expect, it } from 'vitest'
import { createIdentifyPlayer, removeForgedPlayerId } from '../../src/identity/identifyPlayer.ts'
import { addressOfAStoppedService, startRecordingService } from '../support/recordingService.ts'

let stopService: () => Promise<void> = async () => {}
afterEach(() => stopService())

const SESSION_COOKIE = '__Host-session'
const SESSION_EXPIRED = { type: '/problems/session-expired', title: 'Session expired', status: 401, code: 'session-expired' }

/** A route of a future service behind the middleware: it answers the player id it was given. */
function createRouteOfAnotherService(playerIdentityInternalUrl: string) {
    const app = express()
    app.use(removeForgedPlayerId)
    app.get('/api/lobby/rooms', createIdentifyPlayer(playerIdentityInternalUrl), (request: Request, response: Response) => {
        response.json({ playerId: request.headers['x-player-id'] })
    })
    return app
}

/** The internal port of player-identity, answering `status` and `body` to whoever asks. */
async function startInternalIdentity(status: number, body: unknown) {
    const internalIdentity = await startRecordingService((_request, response) => {
        response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
    })
    stopService = internalIdentity.stop
    return internalIdentity
}

describe('identifying the player for the other services', () => {
    it('given the cookie of an open session, when a route of another service is asked, then it receives the player id', async () => {
        const internalIdentity = await startInternalIdentity(200, { playerId: 'account-of-ada' })
        const app = createRouteOfAnotherService(internalIdentity.url)

        const response = await request(app).get('/api/lobby/rooms').set('Cookie', `theme=dark; ${SESSION_COOKIE}=session-of-ada`)

        expect(response.body).toEqual({ playerId: 'account-of-ada' })
        expect(internalIdentity.requests.map(({ url, headers }) => [url, headers.cookie])).toEqual([['/internal/current-player', `${SESSION_COOKIE}=session-of-ada`]])
    })

    it('given an open session and a forged X-Player-Id, when the route is asked, then it receives the real player', async () => {
        const internalIdentity = await startInternalIdentity(200, { playerId: 'account-of-ada' })
        const app = createRouteOfAnotherService(internalIdentity.url)

        const response = await request(app).get('/api/lobby/rooms').set('Cookie', `${SESSION_COOKIE}=session-of-ada`).set('X-Player-Id', 'account-of-grace')

        expect(response.body).toEqual({ playerId: 'account-of-ada' })
    })

    it('given no session cookie and a forged X-Player-Id, when the route is asked, then the answer is 401 session-expired and player-identity is not asked', async () => {
        const internalIdentity = await startInternalIdentity(200, { playerId: 'account-of-ada' })
        const app = createRouteOfAnotherService(internalIdentity.url)

        const response = await request(app).get('/api/lobby/rooms').set('Cookie', 'theme=dark').set('X-Player-Id', 'account-of-grace')

        expect(response.status).toBe(401)
        expect(response.body).toEqual(SESSION_EXPIRED)
        expect(internalIdentity.requests).toEqual([])
    })

    it('given a session player-identity no longer knows, when the route is asked, then the answer is 401 session-expired', async () => {
        const internalIdentity = await startInternalIdentity(401, SESSION_EXPIRED)
        const app = createRouteOfAnotherService(internalIdentity.url)

        const response = await request(app).get('/api/lobby/rooms').set('Cookie', `${SESSION_COOKIE}=ended-session`)

        expect(response.status).toBe(401)
        expect(response.body).toEqual(SESSION_EXPIRED)
    })

    it.each([
        ['a failure of its own', 500, { code: 'server-failure' }],
        ['its limit reached', 429, { code: 'too-many-attempts' }],
        ['an answer without a player id', 200, { player: 'account-of-ada' }],
        ['an empty player id', 200, { playerId: '' }],
    ])('given player-identity answering %s, when the route is asked, then the answer is 502 and the route never runs', async (_case, status, body) => {
        const internalIdentity = await startInternalIdentity(status, body)
        const app = createRouteOfAnotherService(internalIdentity.url)

        const response = await request(app).get('/api/lobby/rooms').set('Cookie', `${SESSION_COOKIE}=session-of-ada`)

        expect(response.status).toBe(502)
        expect(response.body).toEqual({ type: 'about:blank', title: 'Bad Gateway', status: 502 })
    })

    it('given player-identity that never answers, when the route is asked, then the answer is 502 after the wait of the gateway', async () => {
        const silentIdentity = await startRecordingService(() => {})
        stopService = silentIdentity.stop
        const app = createRouteOfAnotherService(silentIdentity.url)
        const askedAt = Date.now()

        const response = await request(app).get('/api/lobby/rooms').set('Cookie', `${SESSION_COOKIE}=session-of-ada`)

        expect(response.status).toBe(502)
        expect(Date.now() - askedAt).toBeGreaterThanOrEqual(2_000)
        expect(Date.now() - askedAt).toBeLessThan(4_000)
    }, 10_000)

    it('given player-identity down, when the route is asked, then the answer is 502', async () => {
        const app = createRouteOfAnotherService(await addressOfAStoppedService())

        const response = await request(app).get('/api/lobby/rooms').set('Cookie', `${SESSION_COOKIE}=session-of-ada`)

        expect(response.status).toBe(502)
    })
})
