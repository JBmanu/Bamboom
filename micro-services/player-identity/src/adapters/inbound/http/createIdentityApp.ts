import express, { type Express, type Router } from 'express'
import type { Logger } from 'pino'
import { createRequestLogger } from './logging/createRequestLogger.ts'
import { answerUnexpectedError, answerUnknownRoute, answerUnreadableBody } from './problems/answerFailedRequests.ts'
import { rejectCrossSiteRequests } from './security/rejectCrossSiteRequests.ts'
import { setSecurityHeaders } from './security/setSecurityHeaders.ts'

/** The largest body any operation needs is a few hundred bytes: anything bigger is refused before it is parsed. */
const LARGEST_BODY = '10kb'

export type IdentityAppDependencies = Readonly<{
    logger: Logger
    /** The only origin allowed to change data, such as `https://localhost:5173`. */
    publicOrigin: string
    /** The operations of the contract, mounted under `/api/identity`. */
    identityRoutes: Router
}>

/** The public HTTP app of the service: security checks, logs and Problem Details around the routes of the contract. */
export function createIdentityApp({ logger, publicOrigin, identityRoutes }: IdentityAppDependencies): Express {
    const app = express()
    app.disable('x-powered-by')
    app.use(createRequestLogger(logger), setSecurityHeaders)
    app.get('/health', (_request, response) => {
        response.json({ status: 'up' })
    })
    app.use('/api/identity', rejectCrossSiteRequests(publicOrigin), express.json({ limit: LARGEST_BODY }), identityRoutes)
    app.use(answerUnknownRoute)
    app.use(answerUnreadableBody, answerUnexpectedError)
    return app
}
