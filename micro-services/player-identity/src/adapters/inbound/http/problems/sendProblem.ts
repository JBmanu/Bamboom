import { STATUS_CODES } from 'node:http'
import type { Response } from 'express'
import { type ProblemCode, problemCatalog } from './problemCatalog.ts'

const PROBLEM_MEDIA_TYPE = 'application/problem+json'

/** Answers with the Problem Details (RFC 9457) of `code`, its status included, and never a `detail`. */
export function sendProblem(response: Response, code: ProblemCode) {
    const { status, title } = problemCatalog[code]
    response
        .status(status)
        .type(PROBLEM_MEDIA_TYPE)
        .json({ type: `/problems/${code}`, title, status, code })
}

/** Answers a status the contract does not list (an unknown route or method): a plain Problem without `code`. */
export function sendUnlistedProblem(response: Response, status: number) {
    response.status(status).type(PROBLEM_MEDIA_TYPE).json({ type: 'about:blank', title: STATUS_CODES[status], status })
}
