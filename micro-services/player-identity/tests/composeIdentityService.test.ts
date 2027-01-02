import type { MongoMemoryServer } from 'mongodb-memory-server'
import { pino } from 'pino'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { connectToDatabase, type DatabaseConnection } from '../src/adapters/outbound/mongodb/connectToDatabase.ts'
import { composeIdentityService, type IdentityService } from '../src/composeIdentityService.ts'
import { durationOfMinutes } from '../src/domain/shared/time.ts'
import { IDENTITY_PATHS, PASSWORD_RESET_COOKIE_NAME, SESSION_COOKIE_NAME } from './support/contractValues.ts'
import { CountingSecretGenerator, RecordingMailer } from './support/fakeTechnicalPorts.ts'
import { setCookieLineOf } from './support/setCookieLines.ts'
import { MONGOD_DOWNLOAD_TIMEOUT, startTestDatabase, TEST_DATABASE_NAME } from './support/testDatabase.ts'
import { ADA, TEST_PUBLIC_ORIGIN } from './support/testIdentities.ts'

const CURRENT_PLAYER_PATH = '/internal/current-player'
const NEW_PASSWORD = 'another horse battery'
const AMPLE_LIMIT = { limit: 1000, windowLength: durationOfMinutes(15) }

/** `name=value` of one cookie the answer sets, ready to send back in a `Cookie` header. */
function cookieSetBy(answer: request.Response, cookieName: string): string {
    const setCookieLine = setCookieLineOf(answer, cookieName)
    if (setCookieLine === undefined) throw new Error(`the answer sets no ${cookieName} cookie`)
    return setCookieLine.split(';')[0] ?? ''
}

describe('composeIdentityService: the wiring that main.ts and the contract server share', () => {
    let mongod: MongoMemoryServer
    let connection: DatabaseConnection
    let mailer: RecordingMailer
    let service: IdentityService

    beforeAll(async () => {
        mongod = await startTestDatabase()
        const connected = await connectToDatabase({ uri: mongod.getUri(), name: TEST_DATABASE_NAME })
        if (!connected.ok) throw new Error('the test database should answer')
        connection = connected.value
    }, MONGOD_DOWNLOAD_TIMEOUT)

    afterAll(async () => {
        await connection.disconnect()
        await mongod.stop()
    })

    beforeEach(async () => {
        await connection.database.dropDatabase()
        mailer = new RecordingMailer()
        service = await composeIdentityService({
            database: connection.database,
            logger: pino({ level: 'silent' }),
            publicOrigin: TEST_PUBLIC_ORIGIN,
            resetCodeSecret: 'a-secret-of-the-wiring-test-only-32char',
            trustedProxyHops: 0,
            mailer,
            secretGenerator: new CountingSecretGenerator(),
            ipLimits: { failedLogIns: AMPLE_LIMIT, registrations: AMPLE_LIMIT },
            requestsPerIp: AMPLE_LIMIT,
            checksResponsesAgainstContract: true,
        })
    })

    async function registerAda() {
        const registration = await request(service.publicApp).post(IDENTITY_PATHS.accounts).send(ADA)
        expect(registration.status).toBe(201)
        return cookieSetBy(registration, SESSION_COOKIE_NAME)
    }

    it('given the session of the public app, when another service asks who owns it, then the internal app knows the player', async () => {
        const sessionCookie = await registerAda()

        const owner = await request(service.internalApp).get(CURRENT_PLAYER_PATH).set('Cookie', sessionCookie)

        expect(owner.status).toBe(200)
        expect(owner.body).toEqual({ playerId: expect.any(String) })
    })

    it('given a reset asked for, when the code is mailed, then the mailer gets the code of the secret generator', async () => {
        await registerAda()

        await request(service.publicApp).post(IDENTITY_PATHS.resetCodeRequests).send({ email: ADA.email })

        await expect.poll(() => mailer.sentMails.map((mail) => mail.code)).toEqual(['000001'])
    })

    it('given a new password after a reset, when the old session asks who it is, then it is closed', async () => {
        const sessionCookie = await registerAda()
        const codeRequest = await request(service.publicApp).post(IDENTITY_PATHS.resetCodeRequests).send({ email: ADA.email })
        const resetCookie = cookieSetBy(codeRequest, PASSWORD_RESET_COOKIE_NAME)
        await request(service.publicApp).post(IDENTITY_PATHS.resetCodeConfirmations).set('Cookie', resetCookie).send({ code: '000001' })

        const newPassword = await request(service.publicApp).put(IDENTITY_PATHS.newPassword).set('Cookie', resetCookie).send({ password: NEW_PASSWORD })
        const oldSession = await request(service.publicApp).get(IDENTITY_PATHS.session).set('Cookie', sessionCookie)

        expect(newPassword.status).toBe(204)
        expect(oldSession.body).toEqual({ player: null })
    })
})
