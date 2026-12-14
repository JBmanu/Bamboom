import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { openSession } from '../../../../../src/domain/session/session.ts'
import { instantAt } from '../../../../../src/domain/shared/time.ts'
import { createAccountTestBed, START, storeAdasAccount } from '../../../../support/accountTestBed.ts'
import { IDENTITY_PATHS, SESSION_COOKIE_NAME } from '../../../../support/contractValues.ts'
import { expectedProblem } from '../../../../support/expectedProblems.ts'
import { fakeSessionToken } from '../../../../support/fakeTechnicalPorts.ts'
import { createIdentityRoutesOnTestBed, createTestIdentityApp } from '../createTestIdentityApp.ts'

const SEVEN_DAYS_IN_SECONDS = 7 * 24 * 60 * 60
const FIFTEEN_MINUTES_IN_SECONDS = 15 * 60
const adaRegistration = { username: 'Ada_99', email: 'ada@example.com', password: 'correct horse' }
const adaCredentials = { email: 'ada@example.com', password: 'correct horse' }
const adasToken = fakeSessionToken(1)

/** The real routes and use cases on in-memory repositories, behind the real app, which checks every answer against the contract. */
function createAccountApp() {
    const testBed = createAccountTestBed()
    const { app, logLines } = createTestIdentityApp(createIdentityRoutesOnTestBed(testBed))
    return { app, logLines, testBed }
}

/** The `Set-Cookie` line of the session cookie, if the answer has one. */
function sessionCookieOf(response: request.Response): string | undefined {
    const cookies: string[] = [response.headers['set-cookie'] ?? []].flat()
    return cookies.find((cookie) => cookie.startsWith(`${SESSION_COOKIE_NAME}=`))
}

/** What the contract asks of the session cookie, whatever its value and lifetime. */
const SESSION_COOKIE_ATTRIBUTES = ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Strict']

async function signInAda(testBed: ReturnType<typeof createAccountTestBed>) {
    const account = await storeAdasAccount(testBed)
    await testBed.sessions.saveSession(openSession({ tokenHash: testBed.sessionTokenHasher.hashSessionToken(adasToken), accountId: account.id, now: instantAt(START) }))
}

describe('POST /accounts', () => {
    it('given a valid registration, when it is sent, then the answer is 201 with the player and a seven-day session cookie', async () => {
        const { app } = createAccountApp()

        const response = await request(app).post(IDENTITY_PATHS.accounts).send(adaRegistration)

        expect(response.status).toBe(201)
        expect(response.body).toEqual({ username: 'Ada_99', email: 'ada@example.com' })
        const cookie = sessionCookieOf(response)
        expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=${fakeSessionToken(1)};`))
        expect(cookie).toContain(`Max-Age=${SEVEN_DAYS_IN_SECONDS}`)
        for (const attribute of SESSION_COOKIE_ATTRIBUTES) expect(cookie).toContain(attribute)
    })

    it('given an email in capitals and with spaces, when it is sent, then the player gets it back as the service stores it', async () => {
        const { app } = createAccountApp()

        const response = await request(app)
            .post(IDENTITY_PATHS.accounts)
            .send({ ...adaRegistration, email: '  Ada@Example.com ' })

        expect(response.body.email).toBe('ada@example.com')
    })

    it.each([
        ['an email already registered', { username: 'someone_else' }, 409, 'email-already-registered'],
        ['a nickname already taken', { email: 'grace@example.com' }, 409, 'username-already-taken'],
        ['a password built on the nickname', { email: 'grace@example.com', username: 'grace', password: 'grace and ada' }, 422, 'password-too-common'],
    ] as const)('given %s, when it is sent, then the answer is %i with its code and no cookie', async (_case, change, status, code) => {
        const { app, testBed } = createAccountApp()
        await storeAdasAccount(testBed)

        const response = await request(app)
            .post(IDENTITY_PATHS.accounts)
            .send({ ...adaRegistration, ...change })

        expect(response.status).toBe(status)
        expect(response.body).toEqual(expectedProblem(code))
        expect(sessionCookieOf(response)).toBeUndefined()
    })
})

describe('POST /session', () => {
    it('given the right email and password, when they are sent, then the answer is the player with a session cookie', async () => {
        const { app, testBed } = createAccountApp()
        await storeAdasAccount(testBed)

        const response = await request(app).post(IDENTITY_PATHS.session).send(adaCredentials)

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ username: 'Ada_99', email: 'ada@example.com' })
        expect(sessionCookieOf(response)).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=${fakeSessionToken(1)};`))
    })

    it('given a wrong password, when it is sent, then the answer is 401 invalid-credentials and no cookie', async () => {
        const { app, testBed } = createAccountApp()
        await storeAdasAccount(testBed)

        const response = await request(app)
            .post(IDENTITY_PATHS.session)
            .send({ ...adaCredentials, password: 'wrong horse' })

        expect(response.status).toBe(401)
        expect(response.body).toEqual(expectedProblem('invalid-credentials'))
        expect(sessionCookieOf(response)).toBeUndefined()
    })

    it('given a blocked email, when it logs in, then the answer is 429 with the whole seconds to wait in Retry-After', async () => {
        const { app, testBed } = createAccountApp()
        await storeAdasAccount(testBed)
        for (let failure = 0; failure < 10; failure += 1) {
            await request(app)
                .post(IDENTITY_PATHS.session)
                .send({ ...adaCredentials, password: 'wrong horse' })
        }
        testBed.clock.moveTo(START + 60_000)

        const response = await request(app).post(IDENTITY_PATHS.session).send(adaCredentials)

        expect(response.status).toBe(429)
        expect(response.body).toEqual(expectedProblem('too-many-attempts'))
        expect(response.headers['retry-after']).toBe(String(FIFTEEN_MINUTES_IN_SECONDS - 60))
    })
})

describe('GET /session', () => {
    it('given the cookie of an open session, when it is asked who is signed in, then the answer is the player', async () => {
        const { app, testBed } = createAccountApp()
        await signInAda(testBed)

        const response = await request(app).get(IDENTITY_PATHS.session).set('Cookie', `${SESSION_COOKIE_NAME}=${adasToken}`)

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ player: { username: 'Ada_99', email: 'ada@example.com' } })
    })

    it.each([
        ['no cookie', undefined],
        ['the token of no session', `${SESSION_COOKIE_NAME}=${fakeSessionToken(2)}`],
    ])('given %s, when it is asked who is signed in, then the answer is player null', async (_case, cookie) => {
        const { app, testBed } = createAccountApp()
        await signInAda(testBed)

        const asking = request(app).get(IDENTITY_PATHS.session)
        if (cookie !== undefined) asking.set('Cookie', cookie)
        const response = await asking

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ player: null })
    })

    it('given a cookie that is not a token, when it is asked who is signed in, then the answer is player null and the database is never asked', async () => {
        const { app, testBed } = createAccountApp()
        testBed.sessions.findSessionByTokenHash = async () => {
            throw new Error('a cookie that is not a token reached the database')
        }

        const response = await request(app).get(IDENTITY_PATHS.session).set('Cookie', `${SESSION_COOKIE_NAME}=not-a-token`)

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ player: null })
    })

    it('given a cookie set by a registration, when it is sent back, then the new player is signed in', async () => {
        const { app } = createAccountApp()
        const registration = await request(app).post(IDENTITY_PATHS.accounts).send(adaRegistration)
        const cookie = sessionCookieOf(registration)?.split(';')[0] ?? ''

        const response = await request(app).get(IDENTITY_PATHS.session).set('Cookie', cookie)

        expect(response.body).toEqual({ player: { username: 'Ada_99', email: 'ada@example.com' } })
    })

    it('given the database fails, when it is asked who is signed in, then the answer is 500 server-failure and the error is logged', async () => {
        const { app, logLines, testBed } = createAccountApp()
        await signInAda(testBed)
        testBed.sessions.findSessionByTokenHash = async () => {
            throw new Error('the database cannot be reached')
        }

        const response = await request(app).get(IDENTITY_PATHS.session).set('Cookie', `${SESSION_COOKIE_NAME}=${adasToken}`)

        expect(response.status).toBe(500)
        expect(response.body).toEqual(expectedProblem('server-failure'))
        expect(logLines.join('\n')).toContain('the database cannot be reached')
    })
})

describe('DELETE /session', () => {
    it('given an open session, when its owner logs out, then the answer is 204, the session is gone and the cookie is cleared', async () => {
        const { app, testBed } = createAccountApp()
        await signInAda(testBed)

        const response = await request(app).delete(IDENTITY_PATHS.session).set('Cookie', `${SESSION_COOKIE_NAME}=${adasToken}`)

        expect(response.status).toBe(204)
        expect(await testBed.sessions.findSessionByTokenHash(testBed.sessionTokenHasher.hashSessionToken(adasToken))).toBeUndefined()
        const cookie = sessionCookieOf(response)
        expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=;`))
        expect(cookie).toContain('Expires=Thu, 01 Jan 1970')
        for (const attribute of SESSION_COOKIE_ATTRIBUTES) expect(cookie).toContain(attribute)
    })

    it('given no cookie, when someone logs out, then the answer is still 204', async () => {
        const { app } = createAccountApp()

        const response = await request(app).delete(IDENTITY_PATHS.session)

        expect(response.status).toBe(204)
    })
})
