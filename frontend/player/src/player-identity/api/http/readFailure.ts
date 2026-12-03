import { failures, tooManyAttemptsUntil, type Failure, type TooManyAttempts } from '../../errors/failures.ts'
import type { ValidationFailure } from '../../errors/validationFailure.ts'
import type { ConnectionFailure } from '../services/authService.ts'
import { computeWaitEnd } from './computeWaitEnd.ts'
import type { IdentityAnswer } from './sendIdentityRequest.ts'
import { translateInvalidInput } from './translateInvalidInput.ts'

/** A failure as the screens receive it: "too many attempts" always comes with the moment to try again. */
type ReadFailure<Accepted extends Failure> = Accepted extends Failure<'tooManyAttempts'> ? TooManyAttempts : Accepted

/** A method without form fields can never end with a ValidationFailure, not even an empty one. */
type FieldValidationFailure<Field extends string> = [Field] extends [never] ? never : ValidationFailure<Field>

/** What one method of the port may end with, besides the failures every call can end with. */
export type ExpectedFailures<Accepted extends Failure, Field extends string> = {
    readonly failures: readonly Accepted[]
    /** The fields of the form, for an `invalid-input` answer. Without them, `invalid-input` is unexpected. */
    readonly formFields?: readonly Field[]
}

const INVALID_INPUT_CODE = 'invalid-input'
const FIRST_SERVER_ERROR_STATUS = 500

const readProblemCode = (body: unknown) =>
    typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string' ? body.code : undefined

const readInvalidFields = (body: unknown) => (typeof body === 'object' && body !== null && 'fields' in body ? body.fields : undefined)

/**
 * Turns an answer that is not a success into the failure the port promises for this method.
 * Failures are told apart by the `code` of the Problem, never by the status: a code the method does not expect,
 * a too-many-attempts without Retry-After or an invalid-input that cannot be translated is an unexpected response.
 */
export function readFailure<Accepted extends Failure, Field extends string = never>(
    answer: IdentityAnswer,
    expected: ExpectedFailures<Accepted, Field>
): ReadFailure<Accepted> | FieldValidationFailure<Field> | ConnectionFailure {
    const code = readProblemCode(answer.body)
    if (code === undefined) return answer.status >= FIRST_SERVER_ERROR_STATUS ? failures.serverFailure : failures.unexpectedResponse
    if (code === failures.serverFailure.code) return failures.serverFailure

    if (code === INVALID_INPUT_CODE) {
        const validationFailure = translateInvalidInput(readInvalidFields(answer.body), expected.formFields ?? [])
        return validationFailure === undefined ? failures.unexpectedResponse : (validationFailure as FieldValidationFailure<Field>)
    }

    const acceptedFailure = expected.failures.find((failure) => failure.code === code)
    if (acceptedFailure === undefined) return failures.unexpectedResponse
    if (acceptedFailure.code !== failures.tooManyAttempts.code) return acceptedFailure as ReadFailure<Accepted>

    const retryAllowedAt = computeWaitEnd(answer.retryAfter, answer.receivedAt)
    return retryAllowedAt === undefined ? failures.unexpectedResponse : (tooManyAttemptsUntil(retryAllowedAt) as ReadFailure<Accepted>)
}
