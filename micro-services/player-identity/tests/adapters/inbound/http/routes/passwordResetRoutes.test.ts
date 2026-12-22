import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createAccountTestBed, START, storeAdasAccount } from '../../../../support/accountTestBed.ts'
import { IDENTITY_PATHS, PASSWORD_RESET_COOKIE_NAME, PASSWORD_RESET_COOKIE_PATH } from '../../../../support/contractValues.ts'
import { expectedProblem } from '../../../../support/expectedProblems.ts'
import { fakeResetCode, fakeResetToken, RecordingMailer } from '../../../../support/fakeTechnicalPorts.ts'
import { createPasswordResetTestBed } from '../../../../support/passwordResetTestBed.ts'
import { attributesOfSetCookie } from '../../../../support/setCookieAttributes.ts'
import { ADA } from '../../../../support/testIdentities.ts'
import { MINUTE, SECOND } from '../../../../support/timeUnits.ts'
import { validEmail } from '../../../../support/validValues.ts'
import { createIdentityRoutesOnTestBed, createTestIdentityApp } from '../createTestIdentityApp.ts'

const THIRTY_MINUTES_IN_SECONDS = (30 * MINUTE) / SECOND
/** What the contract asks of the reset cookie, whatever its value and lifetime. */
const RESET_COOKIE_ATTRIBUTES = [`Path=${PASSWORD_RESET_COOKIE_PATH}`, 'HttpOnly', 'Secure', 'SameSite=Strict']
/** The first token and code the fake generator gives. */
const FIRST_TOKEN = fakeResetToken(1)
const FIRST_CODE = fakeResetCode(1)
const resetCookieWith = (token: string) => `${PASSWORD_RESET_COOKIE_NAME}=${token}`

/** The real routes and use cases on in-memory repositories, behind the real app, which checks every answer against the contract. */
function createPasswordResetApp() {
    const accountTestBed = createAccountTestBed()
    const mailer = new RecordingMailer()
    const testBed = createPasswordResetTestBed({ mailer, clock: accountTestBed.clock })
    const { app } = createTestIdentityApp(createIdentityRoutesOnTestBed(accountTestBed, testBed))
    return { app, testBed, mailer }
}

/** The `Set-Cookie` line of the reset cookie, if the answer has one. */
function resetCookieOf(response: request.Response): string | undefined {
    const cookies: string[] = [response.headers['set-cookie'] ?? []].flat()
    return cookies.find((cookie) => cookie.startsWith(`${PASSWORD_RESET_COOKIE_NAME}=`))
}

/** Express writes `Expires` from the clock of the computer: two answers a second apart differ only there. */
const withoutExpires = (setCookieLine: string | undefined) =>
    setCookieLine
        ?.split('; ')
        .filter((part) => !part.startsWith('Expires='))
        .join('; ')

const askForACode = (app: ReturnType<typeof createPasswordResetApp>['app'], email: string = ADA.email) => request(app).post(IDENTITY_PATHS.resetCodeRequests).send({ email })

const confirmCode = (app: ReturnType<typeof createPasswordResetApp>['app'], code: string, token: string = FIRST_TOKEN) =>
    request(app).post(IDENTITY_PATHS.resetCodeConfirmations).set('Cookie', resetCookieWith(token)).send({ code })

describe('POST /password-reset/code-requests', () => {
    it('given a registered email, when a code is asked, then the answer is 202 with the wait before another one and a thirty-minute reset cookie', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)

        const response = await askForACode(app)

        expect(response.status).toBe(202)
        expect(response.body).toEqual({ resendAfterSeconds: 60 })
        const cookie = resetCookieOf(response)
        expect(cookie).toMatch(new RegExp(`^${resetCookieWith(FIRST_TOKEN)};`))
        expect(cookie).toContain(`Max-Age=${THIRTY_MINUTES_IN_SECONDS}`)
        expect(attributesOfSetCookie(cookie)).toEqual(expect.arrayContaining(RESET_COOKIE_ATTRIBUTES))
    })

    it('given a registered email and an unknown one, when each asks for a code, then the answers are the same but for the token, and only the registered one gets a mail', async () => {
        const registered = createPasswordResetApp()
        await storeAdasAccount(registered.testBed)
        const unknown = createPasswordResetApp()

        const registeredResponse = await askForACode(registered.app)
        const unknownResponse = await askForACode(unknown.app, 'nobody@example.com')

        expect(unknownResponse.status).toBe(registeredResponse.status)
        expect(unknownResponse.body).toEqual(registeredResponse.body)
        expect(withoutExpires(resetCookieOf(unknownResponse))).toBe(withoutExpires(resetCookieOf(registeredResponse)))
        expect(registered.mailer.sentMails).toHaveLength(1)
        expect(unknown.mailer.sentMails).toEqual([])
    })

    it.each([
        ['Italian first', 'it-IT,it;q=0.9,en;q=0.8', 'it'],
        ['only a region of Italian', 'it-IT', 'it'],
        ['English first', 'en-GB,it;q=0.5', 'en'],
        ['a language without a mail', 'fr-FR', 'en'],
    ])('given an app read with %s, when a code is asked, then the mail is in %s', async (_case, acceptLanguage, language) => {
        const { app, testBed, mailer } = createPasswordResetApp()
        await storeAdasAccount(testBed)

        await askForACode(app).set('Accept-Language', acceptLanguage)

        expect(mailer.sentMails.map((mail) => mail.language)).toEqual([language])
    })

    it('given no Accept-Language, when a code is asked, then the mail is in English', async () => {
        const { app, testBed, mailer } = createPasswordResetApp()
        await storeAdasAccount(testBed)

        await askForACode(app)

        expect(mailer.sentMails.map((mail) => mail.language)).toEqual(['en'])
    })

    it('given a code asked 20 seconds ago, when another one is asked, then the answer is 429 with the 40 seconds left and no new cookie', async () => {
        const { app, testBed } = createPasswordResetApp()
        await askForACode(app)
        testBed.clock.moveTo(START + 20 * SECOND)

        const response = await askForACode(app)

        expect(response.status).toBe(429)
        expect(response.body).toEqual(expectedProblem('too-many-attempts'))
        expect(response.headers['retry-after']).toBe('40')
        expect(resetCookieOf(response)).toBeUndefined()
    })
})

describe('POST /password-reset/code-confirmations', () => {
    it('given the code of the mail, when it is confirmed, then the answer is 204 and the cookie lives thirty more minutes', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)
        await askForACode(app)
        testBed.clock.moveTo(START + 5 * MINUTE)

        const response = await confirmCode(app, FIRST_CODE)

        expect(response.status).toBe(204)
        const cookie = resetCookieOf(response)
        expect(cookie).toMatch(new RegExp(`^${resetCookieWith(FIRST_TOKEN)};`))
        expect(cookie).toContain(`Max-Age=${THIRTY_MINUTES_IN_SECONDS}`)
        expect(attributesOfSetCookie(cookie)).toEqual(expect.arrayContaining(RESET_COOKIE_ATTRIBUTES))
    })

    it('given a wrong code, when it is confirmed, then the answer is 422 reset-code-invalid', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)
        await askForACode(app)

        const response = await confirmCode(app, '999999')

        expect(response.status).toBe(422)
        expect(response.body).toEqual(expectedProblem('reset-code-invalid'))
    })

    it('given no reset cookie, when a code is confirmed, then the answer is 422 reset-code-invalid, as for a wrong code', async () => {
        const { app } = createPasswordResetApp()

        const response = await request(app).post(IDENTITY_PATHS.resetCodeConfirmations).send({ code: FIRST_CODE })

        expect(response.status).toBe(422)
        expect(response.body).toEqual(expectedProblem('reset-code-invalid'))
    })

    it('given a reset cookie that is not a token, when a code is confirmed, then the answer is 422 reset-code-invalid, as without a cookie', async () => {
        const { app } = createPasswordResetApp()

        const response = await confirmCode(app, FIRST_CODE, 'not-a-token')

        expect(response.status).toBe(422)
        expect(response.body).toEqual(expectedProblem('reset-code-invalid'))
    })

    it('given a code ten minutes old, when it is confirmed, then the answer is 410 reset-code-expired', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)
        await askForACode(app)
        testBed.clock.moveTo(START + 10 * MINUTE)

        const response = await confirmCode(app, FIRST_CODE)

        expect(response.status).toBe(410)
        expect(response.body).toEqual(expectedProblem('reset-code-expired'))
    })

    it('given five wrong codes, when another one is confirmed, then the answer is 429 with the seconds until the code expires', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)
        await askForACode(app)
        for (let wrongCode = 0; wrongCode < 5; wrongCode += 1) await confirmCode(app, '999999')
        testBed.clock.moveTo(START + 4 * MINUTE)

        const response = await confirmCode(app, FIRST_CODE)

        expect(response.status).toBe(429)
        expect(response.body).toEqual(expectedProblem('too-many-attempts'))
        expect(response.headers['retry-after']).toBe(String((6 * MINUTE) / SECOND))
    })
})

describe('PUT /password-reset/password', () => {
    const chooseNewPassword = (app: ReturnType<typeof createPasswordResetApp>['app'], password = 'a brand new password') =>
        request(app).put(IDENTITY_PATHS.newPassword).set('Cookie', resetCookieWith(FIRST_TOKEN)).send({ password })

    it('given a confirmed code, when a new password is chosen, then the answer is 204, the reset cookie is cleared and the password is changed', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)
        await askForACode(app)
        await confirmCode(app, FIRST_CODE)

        const response = await chooseNewPassword(app)

        expect(response.status).toBe(204)
        const cookie = resetCookieOf(response)
        expect(cookie).toMatch(new RegExp(`^${PASSWORD_RESET_COOKIE_NAME}=;`))
        expect(cookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT')
        expect(attributesOfSetCookie(cookie)).toEqual(expect.arrayContaining(RESET_COOKIE_ATTRIBUTES))
        expect((await testBed.accounts.findAccountByEmail(validEmail(ADA.email)))?.passwordHash).toBe('hashed(a brand new password)')
    })

    it('given a code asked but not confirmed, when a new password is chosen, then the answer is 409 reset-not-confirmed and the cookie stays', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)
        await askForACode(app)

        const response = await chooseNewPassword(app)

        expect(response.status).toBe(409)
        expect(response.body).toEqual(expectedProblem('reset-not-confirmed'))
        expect(resetCookieOf(response)).toBeUndefined()
    })

    it('given no reset cookie, when a new password is chosen, then the answer is 410 reset-proof-expired', async () => {
        const { app } = createPasswordResetApp()

        const response = await request(app).put(IDENTITY_PATHS.newPassword).send({ password: 'a brand new password' })

        expect(response.status).toBe(410)
        expect(response.body).toEqual(expectedProblem('reset-proof-expired'))
    })

    it('given a confirmed code, when a common password is chosen, then the answer is 422 password-too-common and the cookie stays', async () => {
        const { app, testBed } = createPasswordResetApp()
        await storeAdasAccount(testBed)
        await askForACode(app)
        await confirmCode(app, FIRST_CODE)

        const response = await chooseNewPassword(app, 'password123')

        expect(response.status).toBe(422)
        expect(response.body).toEqual(expectedProblem('password-too-common'))
        expect(resetCookieOf(response)).toBeUndefined()
    })
})
