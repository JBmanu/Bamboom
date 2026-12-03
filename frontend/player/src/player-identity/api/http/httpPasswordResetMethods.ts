import { failures } from '../../errors/failures.ts'
import { fail, succeed } from '../../errors/result.ts'
import type { AuthService } from '../services/authService.ts'
import { computeWaitEnd } from './computeWaitEnd.ts'
import { readFailure } from './readFailure.ts'
import { type IdentityConnection, sendIdentityRequest } from './sendIdentityRequest.ts'

const readResendAfterSeconds = (body: unknown) =>
    typeof body === 'object' && body !== null && 'resendAfterSeconds' in body && typeof body.resendAfterSeconds === 'number'
        ? body.resendAfterSeconds
        : null

/** The three steps of the password reset, through the routes under `/password-reset` of the contract. */
export function createHttpPasswordResetMethods(
    connection: IdentityConnection
): Pick<AuthService, 'requestResetCode' | 'confirmResetCode' | 'setNewPassword'> {
    return {
        async requestResetCode(codeRequest) {
            const answer = await sendIdentityRequest(connection, { method: 'POST', path: '/password-reset/code-requests', body: codeRequest })
            if (!answer.ok) return answer
            const resendAllowedAt =
                answer.value.status === 202 ? computeWaitEnd(readResendAfterSeconds(answer.value.body), answer.value.receivedAt) : undefined
            if (resendAllowedAt !== undefined) return succeed({ resendAllowedAt })
            return fail(readFailure(answer.value, { failures: [failures.tooManyAttempts] }))
        },

        async confirmResetCode(codeConfirmation) {
            const answer = await sendIdentityRequest(connection, {
                method: 'POST',
                path: '/password-reset/code-confirmations',
                body: codeConfirmation
            })
            if (!answer.ok) return answer
            if (answer.value.status === 204) return succeed(undefined)
            return fail(
                readFailure(answer.value, {
                    failures: [failures.resetCodeInvalid, failures.resetCodeExpired, failures.tooManyAttempts]
                })
            )
        },

        async setNewPassword(newPassword) {
            const answer = await sendIdentityRequest(connection, { method: 'PUT', path: '/password-reset/password', body: newPassword })
            if (!answer.ok) return answer
            if (answer.value.status === 204) return succeed(undefined)

            return fail(
                readFailure(answer.value, {
                    failures: [failures.passwordTooCommon, failures.resetNotConfirmed, failures.resetProofExpired],
                    formFields: ['password']
                })
            )
        }
    }
}
