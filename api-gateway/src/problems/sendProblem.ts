import { STATUS_CODES } from 'node:http'
import type { Response } from 'express'

const PROBLEM_MEDIA_TYPE = 'application/problem+json'

/** The codes the gateway answers by itself, with the status and title they have in the contract of player-identity. */
const gatewayProblems = {
    'session-expired': { status: 401, title: 'Session expired' },
} as const

export type GatewayProblemCode = keyof typeof gatewayProblems

/** Answers with the Problem Details (RFC 9457) of `code`, as player-identity would: a client reads both the same way. */
export function sendProblem(response: Response, code: GatewayProblemCode) {
    const { status, title } = gatewayProblems[code]
    response
        .status(status)
        .type(PROBLEM_MEDIA_TYPE)
        .json({ type: `/problems/${code}`, title, status, code })
}

/** A status no contract lists (an unknown route, a service that does not answer): a plain Problem without `code`. */
export function sendUnlistedProblem(response: Response, status: number) {
    response.status(status).type(PROBLEM_MEDIA_TYPE).json({ type: 'about:blank', title: STATUS_CODES[status], status })
}
