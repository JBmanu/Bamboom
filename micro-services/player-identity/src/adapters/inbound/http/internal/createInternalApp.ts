import cookieParser from 'cookie-parser'
import express, { type Express, Router } from 'express'
import type { Logger } from 'pino'
import type { IdentifyCurrentPlayer } from '../../../../application/ports/inbound/accountUseCases.ts'
import type { AttemptRule } from '../../../../domain/attempt-limits/attemptWindow.ts'
import { durationOfMinutes } from '../../../../domain/shared/time.ts'
import { createRequestLogger } from '../logging/createRequestLogger.ts'
import { answerUnexpectedError, answerUnknownRoute } from '../problems/answerFailedRequests.ts'
import { sendProblem } from '../problems/sendProblem.ts'
import { limitRequestsPerIp } from '../security/limitRequestsPerIp.ts'
import { setSecurityHeaders } from '../security/setSecurityHeaders.ts'
import { sessionTokenOf } from '../session/sessionCookie.ts'
import { answerContractViolations } from '../validation/answerContractViolations.ts'
import { createContractValidator, INTERNAL_CONTRACT_FILE } from '../validation/createContractValidator.ts'

/**
 * The gateway is the only caller, so its address carries every player: the ceiling only stops a loop or a flood before
 * it reaches the database, about the 100 operations a second of the free Atlas cluster.
 */
export const REQUESTS_PER_CALLER: AttemptRule = { limit: 6000, windowLength: durationOfMinutes(1) }

export type InternalAppDependencies = Readonly<{
    logger: Logger
    identifyCurrentPlayer: IdentifyCurrentPlayer
    /** How many requests one caller may send, whatever the route. */
    requestsPerCaller: AttemptRule
    /** Also checks every answer against the internal contract: on in the tests, off in production. */
    checksResponsesAgainstContract: boolean
}>

/** `GET /internal/current-player`: the owner of the session cookie, or `session-expired`. */
function createInternalRoutes(identifyCurrentPlayer: IdentifyCurrentPlayer): Router {
    const internalRoutes = Router()
    internalRoutes.get('/current-player', async (request, response) => {
        const playerId = await identifyCurrentPlayer(sessionTokenOf(request))
        if (playerId === undefined) return sendProblem(response, 'session-expired')
        response.json({ playerId })
    })
    return internalRoutes
}

/**
 * The second app of the service, listening on its own port for the other services. It shares the logs, the headers
 * and the Problems of the public app, but none of its routes: no CSRF check (no browser reaches it) and no body to read.
 */
export function createInternalApp({ logger, identifyCurrentPlayer, requestsPerCaller, checksResponsesAgainstContract }: InternalAppDependencies): Express {
    const app = express()
    app.disable('x-powered-by')
    app.use(createRequestLogger(logger), setSecurityHeaders)
    app.get('/health', (_request, response) => {
        response.json({ status: 'up' })
    })
    app.use(
        '/internal',
        limitRequestsPerIp(requestsPerCaller),
        cookieParser(),
        createContractValidator({ contractFile: INTERNAL_CONTRACT_FILE, checksResponses: checksResponsesAgainstContract }),
        createInternalRoutes(identifyCurrentPlayer),
    )
    app.use(answerUnknownRoute)
    app.use(answerContractViolations, answerUnexpectedError)
    return app
}
