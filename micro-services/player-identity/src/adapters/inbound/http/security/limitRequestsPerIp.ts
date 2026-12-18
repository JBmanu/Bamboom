import type { RequestHandler } from 'express'
import { type AugmentedRequest, rateLimit } from 'express-rate-limit'
import { type AttemptRule, secondsToWait } from '../../../../domain/attempt-limits/attemptWindow.ts'
import { durationOfMinutes, instantAt } from '../../../../domain/shared/time.ts'
import { sendProblem } from '../problems/sendProblem.ts'

/**
 * A ceiling against floods, over every request of one client. Standards ask for a limit but give no number: it stays
 * well above the rules on failed attempts, because until the proxies are trusted (F23) every client shares one address.
 */
export const REQUESTS_PER_IP: AttemptRule = { limit: 1000, windowLength: durationOfMinutes(15) }

/**
 * Counts the requests of each IP in the memory of the process and answers the extra ones `too-many-attempts`,
 * before any other check reads the request. The library keeps its own clock, so the wait is counted from `Date.now`.
 */
export function limitRequestsPerIp({ limit, windowLength }: AttemptRule): RequestHandler {
    return rateLimit({
        windowMs: windowLength,
        limit,
        standardHeaders: false,
        legacyHeaders: false,
        handler: (request, response) => {
            const { resetTime } = (request as AugmentedRequest).rateLimit
            const retryAllowedAt = instantAt(resetTime?.getTime() ?? Date.now())
            response.set('Retry-After', String(secondsToWait(retryAllowedAt, instantAt(Date.now()))))
            sendProblem(response, 'too-many-attempts')
        },
    })
}
