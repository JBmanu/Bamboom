// @vitest-environment node
import { HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createHttpPasswordResetMethods } from '../../../../src/player-identity/api/http/httpPasswordResetMethods.ts'
import { failures, tooManyAttemptsUntil } from '../../../../src/player-identity/errors/failures.ts'
import { fail, succeed } from '../../../../src/player-identity/errors/result.ts'
import { validationMessageKeys } from '../../../../src/player-identity/schemas/validationMessageKeys.ts'
import {
    ANSWER_RECEIVED_AT,
    identityApi,
    identityApiServer,
    identityProblem,
    testConnection,
    useIdentityApiServer
} from '../../../utils/identityApiServer.ts'
import { ADA, NEW_PASSWORD as psw, RESET_CODE } from '../../../utils/testAccounts.ts'

const CODE_REQUEST = { email: ADA.email }
const CODE_CONFIRMATION = { code: RESET_CODE }
const NEW_PASSWORD = { password: psw }

describe('createHttpPasswordResetMethods', () => {
    useIdentityApiServer()
    const service = createHttpPasswordResetMethods(testConnection)

    describe('requestResetCode', () => {
        it('given the request is taken, when a code is requested, then the server receives the email and the answer carries the moment another code may be asked for', async () => {
            let receivedRequest: unknown
            identityApiServer.use(
                identityApi.post('/password-reset/code-requests', async ({ request, response }) => {
                    receivedRequest = await request.json()
                    return response(202).json({ resendAfterSeconds: 60 })
                })
            )

            expect(await service.requestResetCode(CODE_REQUEST)).toEqual(succeed({ resendAllowedAt: ANSWER_RECEIVED_AT + 60_000 }))
            expect(receivedRequest).toEqual(CODE_REQUEST)
        })

        it('given an accepted request without a valid wait, when a code is requested, then it is an unexpected response', async () => {
            identityApiServer.use(
                identityApi.post('/password-reset/code-requests', ({ response }) =>
                    response.untyped(HttpResponse.json({ resendAfterSeconds: 0 }, { status: 202 }))
                )
            )

            expect(await service.requestResetCode(CODE_REQUEST)).toEqual(fail(failures.unexpectedResponse))
        })

        it('given an email that asked too often, when a code is requested, then the refusal carries the moment the block ends', async () => {
            identityApiServer.use(
                identityApi.post('/password-reset/code-requests', ({ response }) =>
                    response(429).json(identityProblem(429, 'too-many-attempts'), { headers: { 'Retry-After': '45' } })
                )
            )

            expect(await service.requestResetCode(CODE_REQUEST)).toEqual(fail(tooManyAttemptsUntil(ANSWER_RECEIVED_AT + 45_000)))
        })
    })

    describe('confirmResetCode', () => {
        it('given the right code, when it is confirmed, then the server receives it and the answer is a success with nothing in it', async () => {
            let receivedConfirmation: unknown
            identityApiServer.use(
                identityApi.post('/password-reset/code-confirmations', async ({ request, response }) => {
                    receivedConfirmation = await request.json()
                    return response(204).empty()
                })
            )

            expect(await service.confirmResetCode(CODE_CONFIRMATION)).toEqual(succeed(undefined))
            expect(receivedConfirmation).toEqual(CODE_CONFIRMATION)
        })

        it.each([
            [422, 'reset-code-invalid', failures.resetCodeInvalid],
            [410, 'reset-code-expired', failures.resetCodeExpired]
        ] as const)('given an answer %i with %s, when the code is confirmed, then it ends as that failure', async (status, code, expectedFailure) => {
            identityApiServer.use(
                identityApi.post('/password-reset/code-confirmations', ({ response }) =>
                    response.untyped(HttpResponse.json(identityProblem(status, code), { status }))
                )
            )

            expect(await service.confirmResetCode(CODE_CONFIRMATION)).toEqual(fail(expectedFailure))
        })

        it('given too many wrong codes, when the code is confirmed, then the refusal carries the moment the block ends', async () => {
            identityApiServer.use(
                identityApi.post('/password-reset/code-confirmations', ({ response }) =>
                    response(429).json(identityProblem(429, 'too-many-attempts'), { headers: { 'Retry-After': '300' } })
                )
            )

            expect(await service.confirmResetCode(CODE_CONFIRMATION)).toEqual(fail(tooManyAttemptsUntil(ANSWER_RECEIVED_AT + 300_000)))
        })
    })

    describe('setNewPassword', () => {
        it('given a confirmed reset, when the new password is set, then the server receives it and the answer is a success with nothing in it', async () => {
            let receivedPassword: unknown
            identityApiServer.use(
                identityApi.put('/password-reset/password', async ({ request, response }) => {
                    receivedPassword = await request.json()
                    return response(204).empty()
                })
            )

            expect(await service.setNewPassword(NEW_PASSWORD)).toEqual(succeed(undefined))
            expect(receivedPassword).toEqual(NEW_PASSWORD)
        })

        it.each([
            [422, 'password-too-common', failures.passwordTooCommon],
            [409, 'reset-not-confirmed', failures.resetNotConfirmed],
            [410, 'reset-proof-expired', failures.resetProofExpired]
        ] as const)(
            'given an answer %i with %s, when the new password is set, then it ends as that failure',
            async (status, code, expectedFailure) => {
                identityApiServer.use(
                    identityApi.put('/password-reset/password', ({ response }) =>
                        response.untyped(HttpResponse.json(identityProblem(status, code), { status }))
                    )
                )

                expect(await service.setNewPassword(NEW_PASSWORD)).toEqual(fail(expectedFailure))
            }
        )

        it('given a password that breaks a rule, when the new password is set, then the failure is under the password field', async () => {
            identityApiServer.use(
                identityApi.put('/password-reset/password', ({ response }) =>
                    response(400).json({
                        ...identityProblem(400, 'invalid-input'),
                        fields: { password: { rule: 'password-too-short', limits: { minimum: 8 } } }
                    })
                )
            )

            expect(await service.setNewPassword(NEW_PASSWORD)).toEqual(
                fail({
                    kind: 'validation',
                    fieldMessages: { password: { key: validationMessageKeys.passwordTooShort, values: { minimum: 8 } } }
                })
            )
        })
    })
})
