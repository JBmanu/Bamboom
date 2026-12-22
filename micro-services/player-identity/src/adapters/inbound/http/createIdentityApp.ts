import cookieParser from 'cookie-parser'
import express, { type Express, type Router } from 'express'
import type { Logger } from 'pino'
import type { AttemptRule } from '../../../domain/attempt-limits/attemptWindow.ts'
import { createRequestLogger } from './logging/createRequestLogger.ts'
import { answerUnexpectedError, answerUnknownRoute, answerUnreadableBody } from './problems/answerFailedRequests.ts'
import { limitRequestsPerIp } from './security/limitRequestsPerIp.ts'
import { rejectCrossSiteRequests } from './security/rejectCrossSiteRequests.ts'
import { setSecurityHeaders } from './security/setSecurityHeaders.ts'
import { answerContractViolations } from './validation/answerContractViolations.ts'
import { createContractValidator, PUBLIC_CONTRACT_FILE } from './validation/createContractValidator.ts'
import { trimTextFields } from './validation/trimTextFields.ts'

/** The largest body any operation needs is a few hundred bytes: anything bigger is refused before it is parsed. */
const LARGEST_BODY = '10kb'

export type IdentityAppDependencies = Readonly<{
    logger: Logger
    /** The only origin allowed to change data, such as `https://localhost:5173`. */
    publicOrigin: string
    /** The operations of the contract, mounted under `/api/identity`. */
    identityRoutes: Router
    /** How many requests one IP may send under `/api/identity`, whatever the route. */
    requestsPerIp: AttemptRule
    /** How many proxies stand in front of the service (nginx and the gateway): the client is the address they name. */
    trustedProxyHops: number
    /** Also checks every answer against the contract: on in the tests, off in production, where it would cost each request. */
    checksResponsesAgainstContract: boolean
}>

/** The public HTTP app of the service: security checks, logs and Problem Details around the routes of the contract. */
export function createIdentityApp({ logger, publicOrigin, identityRoutes, requestsPerIp, trustedProxyHops, checksResponsesAgainstContract }: IdentityAppDependencies): Express {
    const app = express()
    app.disable('x-powered-by')
    // A fixed number of hops, counted from the right of X-Forwarded-For: what a client writes on the left is never trusted.
    app.set('trust proxy', trustedProxyHops)
    app.use(createRequestLogger(logger), setSecurityHeaders)
    app.get('/health', (_request, response) => {
        response.json({ status: 'up' })
    })
    app.use(
        '/api/identity',
        limitRequestsPerIp(requestsPerIp),
        rejectCrossSiteRequests(publicOrigin),
        express.json({ limit: LARGEST_BODY }),
        cookieParser(),
        trimTextFields,
        createContractValidator({ contractFile: PUBLIC_CONTRACT_FILE, checksResponses: checksResponsesAgainstContract }),
        identityRoutes,
    )
    app.use(answerUnknownRoute)
    app.use(answerUnreadableBody, answerContractViolations, answerUnexpectedError)
    return app
}
