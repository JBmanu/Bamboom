import type { ErrorRequestHandler } from 'express'
import { error as validatorErrors } from 'express-openapi-validator'
import { sendInvalidInput, sendProblem } from '../problems/sendProblem.ts'
import { translateValidationErrors } from './translateValidationErrors.ts'

/**
 * A request the contract refuses: wrong fields give `invalid-input` with the first rule of each field;
 * a body that is not the expected object gives `malformed-request`, one not sent as JSON `unsupported-media-type`.
 */
export const answerContractViolations: ErrorRequestHandler = (error, request, response, next) => {
    if (error instanceof validatorErrors.UnsupportedMediaType) return sendProblem(response, 'unsupported-media-type')
    if (!(error instanceof validatorErrors.BadRequest)) return next(error)
    const invalidFields = translateValidationErrors(error.errors, request.body)
    if (invalidFields === undefined) return sendProblem(response, 'malformed-request')
    sendInvalidInput(response, invalidFields)
}
