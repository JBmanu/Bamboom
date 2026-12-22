import type { RequestHandler } from 'express'
import { type AugmentedRequest, type Options, rateLimit } from 'express-rate-limit'
import { type AttemptRule, secondsToWait } from '../../../../domain/attempt-limits/attemptWindow.ts'
import { durationOfMinutes, instantAt } from '../../../../domain/shared/time.ts'
import { sendProblem } from '../problems/sendProblem.ts'

/**
 * A ceiling against floods, over every request of one client. Standards ask for a limit but give no number: it stays
 * well above the rules on failed attempts, because a university or a home router puts many players behind one address.
 */
export const REQUESTS_PER_IP: AttemptRule = { limit: 1000, windowLength: durationOfMinutes(15) }
/** Higher than the 10 of one email: one address (NAT) can hold many players, and NIST allows up to 100 failures. */
export const FAILED_LOG_INS_PER_IP: AttemptRule = { limit: 100, windowLength: durationOfMinutes(15) }
/** OWASP asks to limit sign-ups without a number: the one of the failed log-ins, counting every registration. */
export const REGISTRATIONS_PER_IP: AttemptRule = { limit: 100, windowLength: durationOfMinutes(15) }

/** The limits of one IP on the routes that cost the most: a password checked or hashed. */
export type IpLimits = Readonly<{ failedLogIns: AttemptRule; registrations: AttemptRule }>

/**
 * Counts the requests of each IP in the memory of the process and answers the extra ones `too-many-attempts`.
 * The IP is the one Express reads behind the trusted proxies (`trust proxy`). The library keeps its own clock,
 * so the wait is counted from `Date.now`.
 */
function createIpLimit({ limit, windowLength }: AttemptRule, extraOptions: Partial<Options> = {}): RequestHandler {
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
        ...extraOptions,
    })
}

/** Every request counts, whatever its answer. */
export function limitRequestsPerIp(rule: AttemptRule): RequestHandler {
    return createIpLimit(rule)
}

/** Only refused requests count (an answer from 400 up): who logs in at the first try never gets near the limit. */
export function limitFailedRequestsPerIp(rule: AttemptRule): RequestHandler {
    return createIpLimit(rule, { skipSuccessfulRequests: true })
}
