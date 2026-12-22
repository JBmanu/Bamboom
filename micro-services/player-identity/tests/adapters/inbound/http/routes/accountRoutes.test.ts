import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { openSession } from '../../../../../src/domain/session/session.ts'
import { durationOfMinutes, instantAt } from '../../../../../src/domain/shared/time.ts'
import { createAccountTestBed, START, storeAdasAccount } from '../../../../support/accountTestBed.ts'
import { IDENTITY_PATHS, SESSION_COOKIE_NAME } from '../../../../support/contractValues.ts'
import { expectedProblem } from '../../../../support/expectedProblems.ts'
import { fakeSessionToken } from '../../../../support/fakeTechnicalPorts.ts'
import { createPasswordResetTestBed } from '../../../../support/passwordResetTestBed.ts'
import { attributesOfSetCookie } from '../../../../support/setCookieAttributes.ts'
import { ADA, ADA_AS_PLAYER, GRACE } from '../../../../support/testIdentities.ts'
import { DAY, MINUTE, SECOND } from '../../../../support/timeUnits.ts'
import { validEmail } from '../../../../support/validValues.ts'
import { createIdentityRoutesOnTestBed, createTestIdentityApp } from '../createTestIdentityApp.ts'

const SEVEN_DAYS_IN_SECONDS = (7 * DAY) / SECOND
const FIFTEEN_MINUTES_IN_SECONDS = (15 * MINUTE) / SECOND
const adaCredentials = { email: ADA.email, password: ADA.password }
const adasToken = fakeSessionToken(1)

/** The real routes and use cases on in-memory repositories, behind the real app, which checks every answer against the contract. */
function createAccountApp() {
    const testBed = createAccountTestBed()
    const { app, logLines } = createTestIdentityApp(createIdentityRoutesOnTestBed(testBed))
    return { app, logLines, testBed }
}

/** Two failed log-ins and three registrations in fifteen minutes: short tests, and two numbers that cannot be swapped unseen. */
function createAccountAppWithFewAttemptsPerIp() {
    const testBed = createAccountTestBed()
    const ipLimits = { failedLogIns: { limit: 2, windowLength: durationOfMinutes(15) }, registrations: { limit: 3, windowLength: durationOfMinutes(15) } }
    const routes = createIdentityRoutesOnTestBed(testBed, createPasswordResetTestBed({ clock: testBed.clock }), ipLimits)
    return { app: createTestIdentityApp(routes).app, testBed }
}

const fromClient = (clientAddress: string) => `${clientAddress}, 172.18.0.5`
const wrongPassword = { ...adaCredentials, password: 'wrong horse' }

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

        const response = await request(app).post(IDENTITY_PATHS.accounts).send(ADA)

        expect(response.status).toBe(201)
        expect(response.body).toEqual(ADA_AS_PLAYER)
        const cookie = sessionCookieOf(response)
        expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=${fakeSessionToken(1)};`))
        expect(cookie).toContain(`Max-Age=${SEVEN_DAYS_IN_SECONDS}`)
        expect(attributesOfSetCookie(cookie)).toEqual(expect.arrayContaining(SESSION_COOKIE_ATTRIBUTES))
    })

    it('given an email in capitals and with spaces, when it is sent, then the player gets it back as the service stores it', async () => {
        const { app } = createAccountApp()

        const response = await request(app)
            .post(IDENTITY_PATHS.accounts)
            .send({ ...ADA, email: '  Ada@Example.com ' })

        expect(response.body.email).toBe(ADA.email)
    })

    it.each([
        ['an email already registered', { username: 'someone_else' }, 409, 'email-already-registered'],
        ['a nickname already taken', { email: GRACE.email }, 409, 'username-already-taken'],
        ['a password built on the nickname', { email: GRACE.email, username: 'grace', password: 'grace and ada' }, 422, 'password-too-common'],
    ] as const)('given %s, when it is sent, then the answer is %i with its code and no cookie', async (_case, change, status, code) => {
        const { app, testBed } = createAccountApp()
        await storeAdasAccount(testBed)

        const response = await request(app)
            .post(IDENTITY_PATHS.accounts)
            .send({ ...ADA, ...change })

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
        expect(response.body).toEqual(ADA_AS_PLAYER)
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

describe('the limits of one ip on the account routes', () => {
    it('given an ip with its failed log-ins used up, when it logs in even with the right password, then the answer is 429 with the wait of the window', async () => {
        const { app, testBed } = createAccountAppWithFewAttemptsPerIp()
        await storeAdasAccount(testBed)
        await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(wrongPassword)
        await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(wrongPassword)

        const response = await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(adaCredentials)

        expect(response.status).toBe(429)
        expect(response.body).toEqual(expectedProblem('too-many-attempts'))
        expect(response.headers['retry-after']).toBe(String(FIFTEEN_MINUTES_IN_SECONDS))
    })

    it('given an ip that logged in successfully more times than the limit, when it logs in again, then it is answered: only failures count', async () => {
        const { app, testBed } = createAccountAppWithFewAttemptsPerIp()
        await storeAdasAccount(testBed)
        await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(adaCredentials)
        await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(adaCredentials)

        const response = await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(adaCredentials)

        expect(response.status).toBe(200)
    })

    it('given an ip with its failed log-ins used up, when another ip logs in, then it is answered', async () => {
        const { app, testBed } = createAccountAppWithFewAttemptsPerIp()
        await storeAdasAccount(testBed)
        await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(wrongPassword)
        await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('203.0.113.7')).send(wrongPassword)

        const response = await request(app).post(IDENTITY_PATHS.session).set('X-Forwarded-For', fromClient('198.51.100.24')).send(adaCredentials)

        expect(response.status).toBe(200)
    })

    it('given an ip that registered as many accounts as the limit, when it registers one more, then the answer is 429 and no account is made', async () => {
        const { app, testBed } = createAccountAppWithFewAttemptsPerIp()
        const allowedStatuses: number[] = []
        for (const name of ['ada', 'grace', 'linus']) {
            const allowed = await request(app)
                .post(IDENTITY_PATHS.accounts)
                .set('X-Forwarded-For', fromClient('203.0.113.7'))
                .send({ email: `${name}@example.com`, username: name, password: 'a long walk home' })
            allowedStatuses.push(allowed.status)
        }

        const response = await request(app)
            .post(IDENTITY_PATHS.accounts)
            .set('X-Forwarded-For', fromClient('203.0.113.7'))
            .send({ email: 'ken@example.com', username: 'ken', password: 'a long walk home' })

        expect(allowedStatuses).toEqual([201, 201, 201])
        expect(response.status).toBe(429)
        expect(response.body).toEqual(expectedProblem('too-many-attempts'))
        expect(await testBed.accounts.findAccountByEmail(validEmail('ken@example.com'))).toBeUndefined()
    })
})

describe('GET /session', () => {
    it('given the cookie of an open session, when it is asked who is signed in, then the answer is the player', async () => {
        const { app, testBed } = createAccountApp()
        await signInAda(testBed)

        const response = await request(app).get(IDENTITY_PATHS.session).set('Cookie', `${SESSION_COOKIE_NAME}=${adasToken}`)

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ player: ADA_AS_PLAYER })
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
        const registration = await request(app).post(IDENTITY_PATHS.accounts).send(ADA)
        const cookie = sessionCookieOf(registration)?.split(';')[0] ?? ''

        const response = await request(app).get(IDENTITY_PATHS.session).set('Cookie', cookie)

        expect(response.body).toEqual({ player: ADA_AS_PLAYER })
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
        expect(attributesOfSetCookie(cookie)).toEqual(expect.arrayContaining(SESSION_COOKIE_ATTRIBUTES))
    })

    it('given no cookie, when someone logs out, then the answer is still 204', async () => {
        const { app } = createAccountApp()

        const response = await request(app).delete(IDENTITY_PATHS.session)

        expect(response.status).toBe(204)
    })
})
