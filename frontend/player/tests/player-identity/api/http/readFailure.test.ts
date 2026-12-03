import { describe, expect, it } from 'vitest'
import { readFailure } from '../../../../src/player-identity/api/http/readFailure.ts'
import type { IdentityAnswer } from '../../../../src/player-identity/api/http/sendIdentityRequest.ts'
import { failures, tooManyAttemptsUntil } from '../../../../src/player-identity/errors/failures.ts'
import { validationMessageKeys } from '../../../../src/player-identity/schemas/validationMessageKeys.ts'

const RECEIVED_AT = Date.UTC(2026, 11, 2, 12, 0, 0)
const LOG_IN_FAILURES = { failures: [failures.invalidCredentials, failures.tooManyAttempts], formFields: ['email', 'password'] as const }

const problemAnswer = (status: number, problem: object, retryAfter: string | null = null): IdentityAnswer => ({
    status,
    body: { type: 'about:blank', title: 'Problem', status, ...problem },
    retryAfter,
    receivedAt: RECEIVED_AT
})

const answerWithoutProblem = (status: number, body: unknown = undefined): IdentityAnswer => ({
    status,
    body,
    retryAfter: null,
    receivedAt: RECEIVED_AT
})

describe('readFailure', () => {
    it('given a code the method expects, when the failure is read, then it is that failure of the catalog', () => {
        expect(readFailure(problemAnswer(401, { code: 'invalid-credentials' }), LOG_IN_FAILURES)).toBe(failures.invalidCredentials)
    })

    it('given a code of the contract that this method does not expect, when the failure is read, then it is an unexpected response', () => {
        expect(readFailure(problemAnswer(409, { code: 'username-already-taken' }), LOG_IN_FAILURES)).toBe(failures.unexpectedResponse)
    })

    it('given too many attempts with Retry-After, when the failure is read, then it carries the moment the wait ends', () => {
        expect(readFailure(problemAnswer(429, { code: 'too-many-attempts' }, '30'), LOG_IN_FAILURES)).toEqual(
            tooManyAttemptsUntil(RECEIVED_AT + 30_000)
        )
    })

    it('given too many attempts without a valid Retry-After, when the failure is read, then it is an unexpected response', () => {
        expect(readFailure(problemAnswer(429, { code: 'too-many-attempts' }), LOG_IN_FAILURES)).toBe(failures.unexpectedResponse)
    })

    it('given invalid input on a field of the form, when the failure is read, then it is the validation failure of that field', () => {
        const answer = problemAnswer(400, { code: 'invalid-input', fields: { email: { rule: 'email-invalid' } } })

        expect(readFailure(answer, LOG_IN_FAILURES)).toEqual({
            kind: 'validation',
            fieldMessages: { email: { key: validationMessageKeys.emailInvalid, values: {} } }
        })
    })

    it('given invalid input for a method without a form, when the failure is read, then it is an unexpected response', () => {
        const answer = problemAnswer(400, { code: 'invalid-input', fields: { email: { rule: 'required' } } })

        expect(readFailure(answer, { failures: [] })).toBe(failures.unexpectedResponse)
    })

    it.each([
        ['the code of a server failure', problemAnswer(500, { code: 'server-failure' }), failures.serverFailure],
        ['a server error without a Problem', answerWithoutProblem(503), failures.serverFailure],
        ['a client error without a Problem', answerWithoutProblem(404), failures.unexpectedResponse],
        ['a success status the method does not expect', answerWithoutProblem(200, { player: null }), failures.unexpectedResponse],
        ['a code that is not text', answerWithoutProblem(401, { code: 401 }), failures.unexpectedResponse],
        ['a code no contract knows', problemAnswer(418, { code: 'teapot' }), failures.unexpectedResponse]
    ])('given %s, when the failure is read, then it is the matching transport failure', (_case, answer, expectedFailure) => {
        expect(readFailure(answer, LOG_IN_FAILURES)).toBe(expectedFailure)
    })
})
