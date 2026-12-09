import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createTestIdentityApp, PUBLIC_ORIGIN, SECRET_IN_AN_ERROR } from './createTestIdentityApp.ts'

const problemOf = (status: number, code: string, title: string) => ({ type: `/problems/${code}`, title, status, code })

describe('cross-site requests', () => {
    const { app } = createTestIdentityApp()

    it.each([
        ['same-origin', undefined],
        [undefined, PUBLIC_ORIGIN],
        [undefined, undefined],
        ['same-origin', 'https://elsewhere.test'],
    ])('given Sec-Fetch-Site %s and Origin %s, when a change is requested, then it is accepted', async (fetchSite, origin) => {
        const change = request(app).delete('/api/identity/probe')
        if (fetchSite !== undefined) change.set('Sec-Fetch-Site', fetchSite)
        if (origin !== undefined) change.set('Origin', origin)

        expect((await change).status).toBe(204)
    })

    it.each([
        ['cross-site', undefined],
        ['same-site', undefined],
        ['none', undefined],
        ['cross-site', PUBLIC_ORIGIN],
        [undefined, 'https://elsewhere.test'],
        [undefined, 'null'],
    ])('given Sec-Fetch-Site %s and Origin %s, when a change is requested, then it is refused without a detail', async (fetchSite, origin) => {
        const change = request(app).post('/api/identity/probe').send({ password: 'never read' })
        if (fetchSite !== undefined) change.set('Sec-Fetch-Site', fetchSite)
        if (origin !== undefined) change.set('Origin', origin)

        const response = await change

        expect(response.status).toBe(403)
        expect(response.body).toEqual(problemOf(403, 'cross-site-request', 'Cross-site request'))
    })

    it('given a request from another site with a broken body, when it arrives, then it is refused before the body is read', async () => {
        const response = await request(app).post('/api/identity/probe').set('Sec-Fetch-Site', 'cross-site').set('Content-Type', 'application/json').send('{"email":')

        expect(response.body.code).toBe('cross-site-request')
    })

    it('given a request from another site, when it only reads, then it is answered', async () => {
        const response = await request(app).get('/api/identity/probe').set('Sec-Fetch-Site', 'cross-site')

        expect(response.status).toBe(200)
    })
})

describe('security headers', () => {
    const { app } = createTestIdentityApp()

    it.each([
        ['an answer', '/api/identity/probe'],
        ['a problem', '/api/identity/probe/problems/server-failure'],
        ['an unknown route', '/api/identity/unknown'],
    ])('given %s, when it is sent, then it is never cached nor sniffed and does not name the framework', async (_answer, path) => {
        const response = await request(app).get(path)

        expect(response.headers['cache-control']).toBe('no-store')
        expect(response.headers['x-content-type-options']).toBe('nosniff')
        expect(response.headers).not.toHaveProperty('x-powered-by')
    })
})

describe('bodies that cannot be read', () => {
    const { app } = createTestIdentityApp()

    it('given a body that is not valid JSON, when it arrives, then the answer is malformed-request', async () => {
        const response = await request(app).post('/api/identity/probe').set('Content-Type', 'application/json').send('{"email":')

        expect(response.status).toBe(400)
        expect(response.body).toEqual(problemOf(400, 'malformed-request', 'Malformed request'))
    })

    it('given a body larger than any operation needs, when it arrives, then the answer is request-too-large', async () => {
        const response = await request(app)
            .post('/api/identity/probe')
            .send({ username: 'a'.repeat(11_000) })

        expect(response.status).toBe(413)
        expect(response.body).toEqual(problemOf(413, 'request-too-large', 'Request too large'))
    })

    it('given a body within the limit, when it arrives, then the route receives it parsed', async () => {
        const body = { username: 'a'.repeat(9_000) }

        const response = await request(app).post('/api/identity/probe').send(body)

        expect(response.body).toEqual({ receivedBody: body })
    })
})

describe('failures nobody expected', () => {
    it.each(['thrown-error', 'rejected-promise'])('given a route that fails with a %s, when it is called, then the answer is server-failure without the error', async (failure) => {
        const { app } = createTestIdentityApp()

        const response = await request(app).get(`/api/identity/probe/${failure}`)

        expect(response.status).toBe(500)
        expect(response.body).toEqual(problemOf(500, 'server-failure', 'Server failure'))
        expect(response.text).not.toContain('database-password')
    })

    it('given a route that throws, when it is called, then the error and its stack are in the logs', async () => {
        const { app, logLines } = createTestIdentityApp()

        await request(app).get('/api/identity/probe/thrown-error')

        const errorLine = logLines.map((line) => JSON.parse(line)).find((entry) => entry.err !== undefined)
        expect(errorLine.err.message).toBe(SECRET_IN_AN_ERROR)
        expect(errorLine.err.stack).toContain('createTestIdentityApp')
    })
})

describe('routes outside the contract', () => {
    const { app } = createTestIdentityApp()

    it.each(['/api/identity/unknown', '/unknown'])('given the unknown path %s, when it is requested, then the answer is a 404 Problem without code', async (path) => {
        const response = await request(app).get(path)

        expect(response.status).toBe(404)
        expect(response.headers['content-type']).toContain('application/problem+json')
        expect(response.body).toEqual({ type: 'about:blank', title: 'Not Found', status: 404 })
    })

    it('given the health check, when it is requested, then the service says it is up', async () => {
        const response = await request(app).get('/health')

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ status: 'up' })
    })
})

describe('request logs', () => {
    it('given cookies and a password, when a request is logged, then neither reaches the logs', async () => {
        const { app, logLines } = createTestIdentityApp()

        await request(app).post('/api/identity/probe').set('Cookie', '__Host-session=session-token-from-the-browser').send({ password: 'password-from-the-form' })

        const logs = logLines.join('\n')
        expect(logs).toContain('[secret]')
        expect(logs).not.toContain('session-token-from-the-browser')
        expect(logs).not.toContain('session-token-from-the-server')
        expect(logs).not.toContain('password-from-the-form')
    })
})
