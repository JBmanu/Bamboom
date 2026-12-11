import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { IDENTITY_API, IDENTITY_PATHS, PROBLEM_CONTENT_TYPE, SESSION_COOKIE_NAME } from '../../../support/contractValues.ts'
import { expectedProblem } from '../../../support/expectedProblems.ts'
import { DATABASE_PASSWORD, OTHER_SITE_ORIGIN, TEST_PUBLIC_ORIGIN, VALID_REGISTRATION } from '../../../support/testIdentities.ts'
import { createTestIdentityApp, PROBE_PATH, SECRET_IN_AN_ERROR, SESSION_TOKEN_FROM_THE_SERVER } from './createTestIdentityApp.ts'

describe('cross-site requests', () => {
    const { app } = createTestIdentityApp()

    it.each([
        ['same-origin', undefined],
        [undefined, TEST_PUBLIC_ORIGIN],
        [undefined, undefined],
        ['same-origin', OTHER_SITE_ORIGIN],
    ])('given Sec-Fetch-Site %s and Origin %s, when a change is requested, then it is accepted', async (fetchSite, origin) => {
        const change = request(app).delete(PROBE_PATH)
        if (fetchSite !== undefined) change.set('Sec-Fetch-Site', fetchSite)
        if (origin !== undefined) change.set('Origin', origin)

        expect((await change).status).toBe(204)
    })

    it.each([
        ['cross-site', undefined],
        ['same-site', undefined],
        ['none', undefined],
        ['cross-site', TEST_PUBLIC_ORIGIN],
        [undefined, OTHER_SITE_ORIGIN],
        [undefined, 'null'],
    ])('given Sec-Fetch-Site %s and Origin %s, when a change is requested, then it is refused without a detail', async (fetchSite, origin) => {
        const change = request(app).post(PROBE_PATH).send({ password: 'never read' })
        if (fetchSite !== undefined) change.set('Sec-Fetch-Site', fetchSite)
        if (origin !== undefined) change.set('Origin', origin)

        const response = await change

        expect(response.status).toBe(403)
        expect(response.body).toEqual(expectedProblem('cross-site-request'))
    })

    it('given a request from another site with a broken body, when it arrives, then it is refused before the body is read', async () => {
        const response = await request(app).post(PROBE_PATH).set('Sec-Fetch-Site', 'cross-site').set('Content-Type', 'application/json').send('{"email":')

        expect(response.body.code).toBe('cross-site-request')
    })

    it('given a request from another site, when it only reads, then it is answered', async () => {
        const response = await request(app).get(PROBE_PATH).set('Sec-Fetch-Site', 'cross-site')

        expect(response.status).toBe(200)
    })
})

describe('security headers', () => {
    const { app } = createTestIdentityApp()

    it.each([
        ['an answer', PROBE_PATH],
        ['a problem', `${PROBE_PATH}/problems/server-failure`],
        ['an unknown route', `${IDENTITY_API}/unknown`],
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
        const response = await request(app).post(PROBE_PATH).set('Content-Type', 'application/json').send('{"email":')

        expect(response.status).toBe(400)
        expect(response.body).toEqual(expectedProblem('malformed-request'))
    })

    it('given a body larger than any operation needs, when it arrives, then the answer is request-too-large', async () => {
        const response = await request(app)
            .post(PROBE_PATH)
            .send({ username: 'a'.repeat(11_000) })

        expect(response.status).toBe(413)
        expect(response.body).toEqual(expectedProblem('request-too-large'))
    })

    it('given a body within the limit, when it arrives, then the route receives it parsed', async () => {
        const body = { username: 'a'.repeat(9_000) }

        const response = await request(app).post(PROBE_PATH).send(body)

        expect(response.body).toEqual({ receivedBody: body })
    })
})

describe('failures nobody expected', () => {
    it.each(['thrown-error', 'rejected-promise'])('given a route that fails with a %s, when it is called, then the answer is server-failure without the error', async (failure) => {
        const { app } = createTestIdentityApp()

        const response = await request(app).get(`${PROBE_PATH}/${failure}`)

        expect(response.status).toBe(500)
        expect(response.body).toEqual(expectedProblem('server-failure'))
        expect(response.text).not.toContain(DATABASE_PASSWORD)
    })

    it('given a route that throws, when it is called, then the error and its stack are in the logs', async () => {
        const { app, logLines } = createTestIdentityApp()

        await request(app).get(`${PROBE_PATH}/thrown-error`)

        const errorLine = logLines.map((line) => JSON.parse(line)).find((entry) => entry.err !== undefined)
        expect(errorLine.err.message).toBe(SECRET_IN_AN_ERROR)
        expect(errorLine.err.stack).toContain('createTestIdentityApp')
    })
})

describe('routes outside the contract', () => {
    const { app } = createTestIdentityApp()

    it.each([`${IDENTITY_API}/unknown`, '/unknown'])('given the unknown path %s, when it is requested, then the answer is a 404 Problem without code', async (path) => {
        const response = await request(app).get(path)

        expect(response.status).toBe(404)
        expect(response.headers['content-type']).toBe(PROBLEM_CONTENT_TYPE)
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

        await request(app).post(PROBE_PATH).set('Cookie', `${SESSION_COOKIE_NAME}=session-token-from-the-browser`).send({ password: 'password-from-the-form' })

        const logs = logLines.join('\n')
        expect(logs).toContain('[secret]')
        expect(logs).not.toContain('session-token-from-the-browser')
        expect(logs).not.toContain(SESSION_TOKEN_FROM_THE_SERVER)
        expect(logs).not.toContain('password-from-the-form')
    })
})

describe('requests against the contract', () => {
    const { app } = createTestIdentityApp()
    const register = (body: unknown) =>
        request(app)
            .post(IDENTITY_PATHS.accounts)
            .send(body as object)

    it('given fields that break their rules, when they arrive, then the answer is invalid-input with the first rule of each', async () => {
        const response = await register({ username: 'a!', email: '', password: 'p'.repeat(129) })

        expect(response.status).toBe(400)
        expect(response.body).toEqual({
            ...expectedProblem('invalid-input'),
            fields: {
                username: { rule: 'username-too-short', limits: { minimum: 3 } },
                email: { rule: 'required' },
                password: { rule: 'password-too-long', limits: { maximum: 128 } },
            },
        })
    })

    it('given spaces around the username and the email, when they arrive, then they are trimmed and the password keeps its own', async () => {
        const sevenCharactersWithinSpaces = ' 1234567 '

        const response = await register({ username: `  ${VALID_REGISTRATION.username} `, email: ` ${VALID_REGISTRATION.email}  `, password: sevenCharactersWithinSpaces })

        expect(response.status).toBe(201)
        expect(response.body).toEqual({ username: VALID_REGISTRATION.username, email: VALID_REGISTRATION.email })
    })

    it.each([
        ['a list', [{ username: 'ada' }]],
        ['a field the operation does not know', { ...VALID_REGISTRATION, isAdmin: true }],
    ])('given a body with %s, when it arrives, then the answer is malformed-request', async (_shape, body) => {
        const response = await register(body)

        expect(response.status).toBe(400)
        expect(response.body).toEqual(expectedProblem('malformed-request'))
    })

    it.each([
        ['as text', (change: request.Test) => change.set('Content-Type', 'text/plain').send('ada')],
        ['without a body', (change: request.Test) => change],
    ])('given a change sent %s, when it arrives, then the answer is unsupported-media-type', async (_shape, sendBody) => {
        const response = await sendBody(request(app).post(IDENTITY_PATHS.accounts))

        expect(response.status).toBe(415)
        expect(response.body).toEqual(expectedProblem('unsupported-media-type'))
    })

    it('given a query parameter the contract does not list, when it arrives, then it is ignored', async () => {
        const response = await request(app).post(`${IDENTITY_PATHS.accounts}?source=link`).send(VALID_REGISTRATION)

        expect(response.status).toBe(201)
    })

    it('given a route that answers outside the contract, when it is called in the tests, then the answer becomes server-failure', async () => {
        const response = await request(app).get(IDENTITY_PATHS.pendingGoogleProfile)

        expect(response.status).toBe(500)
        expect(response.body.code).toBe('server-failure')
    })
})
