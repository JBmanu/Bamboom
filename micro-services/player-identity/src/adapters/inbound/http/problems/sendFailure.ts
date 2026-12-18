import type { Response } from 'express'
import { secondsToWait, type TooManyAttempts } from '../../../../domain/attempt-limits/attemptWindow.ts'
import type { Instant } from '../../../../domain/shared/time.ts'
import type { ProblemCode } from './problemCatalog.ts'
import { sendProblem } from './sendProblem.ts'

/** Answers the failure of a use case; a block also says in `Retry-After` how many seconds are left, counted from `now`. */
export function sendFailure(response: Response, failure: Readonly<{ code: ProblemCode }> | TooManyAttempts, now: Instant) {
    if ('retryAllowedAt' in failure) response.set('Retry-After', String(secondsToWait(failure.retryAllowedAt, now)))
    sendProblem(response, failure.code)
}
