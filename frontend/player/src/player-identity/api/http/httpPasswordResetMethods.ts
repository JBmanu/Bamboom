import { failures } from '../../errors/failures.ts'
import { fail, succeed } from '../../errors/result.ts'
import type { AuthService } from '../services/authService.ts'
import { computeWaitEnd } from './computeWaitEnd.ts'
import { readFailure } from './readFailure.ts'
import { type IdentityConnection, sendIdentityRequest } from './sendIdentityRequest.ts'
import { readBodyField } from './readBodyField.ts'

function readResendAfterSeconds(body: unknown) {
    const resendAfterSeconds = readBodyField(body, 'resendAfterSeconds')
    return typeof resendAfterSeconds === 'number' ? resendAfterSeconds : null
}

/** The three steps of the password reset, through the routes under `/password-reset` of the contract. */
export function createHttpPasswordResetMethods(
    connection: IdentityConnection
): Pick<AuthService, 'requestResetCode' | 'confirmResetCode' | 'setNewPassword'> {
    return {
        async requestResetCode({ email }) {
            const answer = await sendIdentityRequest(connection, { method: 'POST', path: '/password-reset/code-requests', body: { email } })
            if (!answer.ok) return answer
            const resendAllowedAt =
                answer.value.status === 202 ? computeWaitEnd(readResendAfterSeconds(answer.value.body), answer.value.receivedAt) : undefined
            if (resendAllowedAt !== undefined) return succeed({ resendAllowedAt })
            return fail(readFailure(answer.value, { failures: [failures.tooManyAttempts] }))
        },

        async confirmResetCode({ code }) {
            const answer = await sendIdentityRequest(connection, {
                method: 'POST',
                path: '/password-reset/code-confirmations',
                body: { code }
            })
            if (!answer.ok) return answer
            if (answer.value.status === 204) return succeed(undefined)
            return fail(
                readFailure(answer.value, {
                    failures: [failures.resetCodeInvalid, failures.resetCodeExpired, failures.tooManyAttempts]
                })
            )
        },

        async setNewPassword({ password }) {
            const answer = await sendIdentityRequest(connection, { method: 'PUT', path: '/password-reset/password', body: { password } })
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
