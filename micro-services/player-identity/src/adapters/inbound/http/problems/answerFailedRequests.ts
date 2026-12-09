import type { ErrorRequestHandler, RequestHandler } from 'express'
import type { ProblemCode } from './problemCatalog.ts'
import { sendProblem, sendUnlistedProblem } from './sendProblem.ts'

/** The `type` that the JSON body parser of Express puts on its errors, with the code the client receives. */
const CODE_OF_UNREADABLE_BODY: Readonly<Record<string, ProblemCode>> = {
    'entity.parse.failed': 'malformed-request',
    'entity.too.large': 'request-too-large',
}

/** Last route: nothing matched the path. */
export const answerUnknownRoute: RequestHandler = (_request, response) => {
    sendUnlistedProblem(response, 404)
}

/** A body that cannot be read is the client's fault: it gets its own code, not `server-failure`. */
export const answerUnreadableBody: ErrorRequestHandler = (error, _request, response, next) => {
    const code = CODE_OF_UNREADABLE_BODY[error?.type]
    if (code === undefined) return next(error)
    sendProblem(response, code)
}

/**
 * Last error handler: the error is logged with its stack, the client only learns that the service failed.
 * Express recognises an error handler by its four parameters, so `_next` stays even if unused.
 */
export const answerUnexpectedError: ErrorRequestHandler = (error, request, response, _next) => {
    request.log.error({ err: error }, 'unexpected error while answering a request')
    sendProblem(response, 'server-failure')
}
