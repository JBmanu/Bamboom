import { Router } from 'express'
import { pino } from 'pino'
import { createIdentityApp } from '../../../../src/adapters/inbound/http/createIdentityApp.ts'
import type { ProblemCode } from '../../../../src/adapters/inbound/http/problems/problemCatalog.ts'
import { sendProblem } from '../../../../src/adapters/inbound/http/problems/sendProblem.ts'
import { createIdentityRoutes } from '../../../../src/adapters/inbound/http/routes/createIdentityRoutes.ts'
import type { IpLimits } from '../../../../src/adapters/inbound/http/security/limitRequestsPerIp.ts'
import { cancelGoogleProfile, completeGoogleProfile, fetchPendingGoogleProfile } from '../../../../src/application/use-cases/googleProfileUseCases.ts'
import type { AttemptRule } from '../../../../src/domain/attempt-limits/attemptWindow.ts'
import { durationOfMinutes } from '../../../../src/domain/shared/time.ts'
import { createAccountTestBed } from '../../../support/accountTestBed.ts'
import { IDENTITY_API, SESSION_COOKIE_NAME } from '../../../support/contractValues.ts'
import { createPasswordResetTestBed } from '../../../support/passwordResetTestBed.ts'
import { DATABASE_PASSWORD, TEST_PUBLIC_ORIGIN } from '../../../support/testIdentities.ts'

/** Where the probe routes answer: they are not in the contract, so the validator leaves them alone. */
export const PROBE_PATH = `${IDENTITY_API}/probe`
export const SECRET_IN_AN_ERROR = `mongodb://admin:${DATABASE_PASSWORD}@cluster`
export const SESSION_TOKEN_FROM_THE_SERVER = 'session-token-from-the-server'

/** Routes that only exist in the tests, to reach every path of the app around them; the last two answer operations of the contract. */
function createProbeRoutes() {
    const probeRoutes = Router()
    probeRoutes.get('/probe', (_request, response) => {
        response.json({ answeredBy: 'probe' })
    })
    probeRoutes.post('/probe', (request, response) => {
        response.cookie(SESSION_COOKIE_NAME, SESSION_TOKEN_FROM_THE_SERVER, { secure: true, httpOnly: true })
        response.json({ receivedBody: request.body })
    })
    probeRoutes.delete('/probe', (_request, response) => {
        response.status(204).end()
    })
    probeRoutes.get('/probe/thrown-error', () => {
        throw new Error(SECRET_IN_AN_ERROR)
    })
    probeRoutes.get('/probe/rejected-promise', async () => {
        throw new Error(SECRET_IN_AN_ERROR)
    })
    probeRoutes.get('/probe/problems/:code', (request, response) => {
        sendProblem(response, request.params.code as ProblemCode)
    })
    probeRoutes.post('/accounts', (request, response) => {
        response.status(201).json({ username: request.body.username, email: request.body.email })
    })
    probeRoutes.get('/google/pending-profile', (_request, response) => {
        response.json({ profile: 'an answer the contract does not allow' })
    })
    return probeRoutes
}

/** High enough that no test reaches it by chance: the tests of the limits give their own. */
const REQUESTS_PER_IP_IN_TESTS: AttemptRule = { limit: 1000, windowLength: durationOfMinutes(15) }
const IP_LIMITS_IN_TESTS: IpLimits = { failedLogIns: REQUESTS_PER_IP_IN_TESTS, registrations: REQUESTS_PER_IP_IN_TESTS }
/** As in compose and production, nginx and the gateway: requests without X-Forwarded-For come from the test client itself. */
const TRUSTED_PROXY_HOPS_IN_TESTS = 2

type TestAppChoices = Readonly<{ requestsPerIp?: AttemptRule; trustedProxyHops?: number }>

/** The real app, around the probe routes unless others are given, with its log lines kept in memory. */
export function createTestIdentityApp(
    identityRoutes: Router = createProbeRoutes(),
    { requestsPerIp = REQUESTS_PER_IP_IN_TESTS, trustedProxyHops = TRUSTED_PROXY_HOPS_IN_TESTS }: TestAppChoices = {},
) {
    const logLines: string[] = []
    const logger = pino({}, { write: (line: string) => logLines.push(line) })
    const app = createIdentityApp({
        logger,
        publicOrigin: TEST_PUBLIC_ORIGIN,
        identityRoutes,
        requestsPerIp,
        trustedProxyHops,
        checksResponsesAgainstContract: true,
    })
    return { app, logLines }
}

/**
 * The real routes on the use cases of the test beds: in-memory repositories and fake ports, kept at hand to set up and to look into.
 * The reset test bed shares the clock of the account one: the routes count every wait from one clock.
 */
export function createIdentityRoutesOnTestBed(
    testBed = createAccountTestBed(),
    resetTestBed = createPasswordResetTestBed({ clock: testBed.clock }),
    ipLimits = IP_LIMITS_IN_TESTS,
) {
    return createIdentityRoutes({
        register: testBed.register,
        logIn: testBed.logIn,
        fetchCurrentPlayer: testBed.fetchCurrentPlayer,
        logOut: testBed.logOut,
        requestResetCode: resetTestBed.requestResetCode,
        confirmResetCode: resetTestBed.confirmResetCode,
        setNewPassword: resetTestBed.setNewPassword,
        clock: testBed.clock,
        ipLimits,
        fetchPendingGoogleProfile,
        cancelGoogleProfile,
        completeGoogleProfile,
    })
}
