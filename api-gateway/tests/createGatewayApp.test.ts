import request from 'supertest'
import { afterEach, describe, expect, it } from 'vitest'
import { createGatewayApp } from '../src/createGatewayApp.ts'
import { addressOfAStoppedService, startRecordingService } from './support/recordingService.ts'

let stopService: () => Promise<void> = async () => {}
afterEach(() => stopService())

/** The gateway in front of a recording player-identity. */
async function startGatewayInFrontOfIdentity(answer?: Parameters<typeof startRecordingService>[0]) {
    const identity = await startRecordingService(answer)
    stopService = identity.stop
    return { gateway: createGatewayApp({ playerIdentityUrl: identity.url }), identity }
}

const RESET_COOKIE = '__Secure-password-reset=reset-token; Max-Age=1800; Path=/api/identity/password-reset; HttpOnly; Secure; SameSite=Strict'

describe('the identity api through the gateway', () => {
    it('given a request under /api/identity, when the gateway forwards it, then the service receives the whole path', async () => {
        const { gateway, identity } = await startGatewayInFrontOfIdentity()

        await request(gateway).get('/api/identity/session?lang=it')

        expect(identity.requests.map(({ method, url }) => `${method} ${url}`)).toEqual(['GET /api/identity/session?lang=it'])
    })

    it('given a body, when the gateway forwards it, then the service receives it untouched', async () => {
        const { gateway, identity } = await startGatewayInFrontOfIdentity()
        const body = '{"email":"ada@example.com","password":"a long walk home"}'

        await request(gateway).post('/api/identity/session').set('Content-Type', 'application/json').send(body)

        expect(identity.requests[0]?.body).toBe(body)
        expect(identity.requests[0]?.headers['content-type']).toBe('application/json')
    })

    it('given the service sets the reset cookie, when the answer crosses the gateway, then the cookie and its path arrive unchanged', async () => {
        const { gateway } = await startGatewayInFrontOfIdentity((_request, response) => {
            response.writeHead(201, { 'set-cookie': RESET_COOKIE, 'content-type': 'application/json' }).end('{}')
        })

        const response = await request(gateway).post('/api/identity/password-reset/code-requests').send({ email: 'ada@example.com' })

        expect(response.status).toBe(201)
        expect(response.headers['set-cookie']).toEqual([RESET_COOKIE])
    })

    it('given a client that sends its own X-Player-Id, when the gateway forwards the request, then the service never receives it', async () => {
        const { gateway, identity } = await startGatewayInFrontOfIdentity()

        await request(gateway).get('/api/identity/session').set('X-Player-Id', 'account-of-somebody-else')

        expect(identity.requests[0]?.headers).not.toHaveProperty('x-player-id')
    })

    it('given no X-Forwarded-For, when the gateway forwards the request, then it writes the address it was called from', async () => {
        const { gateway, identity } = await startGatewayInFrontOfIdentity()

        await request(gateway).get('/api/identity/session')

        expect(String(identity.requests[0]?.headers['x-forwarded-for'])).toMatch(/^(::ffff:)?127\.0\.0\.1$/)
    })

    it('given the client written by nginx in X-Forwarded-For, when the gateway forwards the request, then it adds nginx after it', async () => {
        const { gateway, identity } = await startGatewayInFrontOfIdentity()

        await request(gateway).get('/api/identity/session').set('X-Forwarded-For', '203.0.113.7')

        const forwardedFor = String(identity.requests[0]?.headers['x-forwarded-for']).split(', ')
        expect(forwardedFor).toHaveLength(2)
        expect(forwardedFor[0]).toBe('203.0.113.7')
        expect(forwardedFor[1]).toMatch(/^(::ffff:)?127\.0\.0\.1$/)
    })

    it('given player-identity down, when a request is forwarded, then the answer is 502 without a code', async () => {
        const gateway = createGatewayApp({ playerIdentityUrl: await addressOfAStoppedService() })

        const response = await request(gateway).get('/api/identity/session')

        expect(response.status).toBe(502)
        expect(response.headers['content-type']).toMatch(/^application\/problem\+json/)
        expect(response.body).toEqual({ type: 'about:blank', title: 'Bad Gateway', status: 502 })
    })
})

describe('what the gateway does not forward', () => {
    it.each([
        ['an api without a service yet', '/api/lobby/rooms'],
        ['a path that only starts like the identity api', '/api/identityx/session'],
        ['the old prefix of the identity api', '/api/players/session'],
    ])('given %s, when it is asked, then the answer is 404 and no service is called', async (_case, path) => {
        const { gateway, identity } = await startGatewayInFrontOfIdentity()

        const response = await request(gateway).get(path)

        expect(response.status).toBe(404)
        expect(response.body).toEqual({ type: 'about:blank', title: 'Not Found', status: 404 })
        expect(identity.requests).toEqual([])
    })

    it('given the gateway, when its health is asked, then it is up', async () => {
        const { gateway } = await startGatewayInFrontOfIdentity()

        expect((await request(gateway).get('/health')).body).toEqual({ status: 'up' })
    })
})
