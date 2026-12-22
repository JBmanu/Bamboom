import { type Request, Router } from 'express'
import type { ConfirmResetCode, RequestResetCode, SetNewPassword } from '../../../../application/ports/inbound/passwordResetUseCases.ts'
import { type MailLanguage, mailLanguages } from '../../../../application/ports/outbound/mailer.ts'
import type { Clock } from '../../../../application/ports/outbound/technicalPorts.ts'
import { createEmailAddress } from '../../../../domain/account/emailAddress.ts'
import { createNewPassword } from '../../../../domain/account/newPassword.ts'
import { secondsToWait } from '../../../../domain/attempt-limits/attemptWindow.ts'
import { readResetCode } from '../../../../domain/password-reset/resetCode.ts'
import { clearPasswordResetCookie, resetTokenOf, setPasswordResetCookie } from '../password-reset/passwordResetCookie.ts'
import { sendFailure } from '../problems/sendFailure.ts'
import { acceptedValueOf } from './acceptedValueOf.ts'

export type PasswordResetRouteDependencies = Readonly<{
    requestResetCode: RequestResetCode
    confirmResetCode: ConfirmResetCode
    setNewPassword: SetNewPassword
    /** For `resendAfterSeconds` and `Retry-After`: the seconds are counted from the same clock as the waits. */
    clock: Clock
}>

/** The language of the app, from `Accept-Language`: the first one the person prefers among the mails, else the default. */
function chooseMailLanguage(request: Request): MailLanguage {
    const preferredLanguage = request.acceptsLanguages(...mailLanguages)
    return mailLanguages.find((language) => language === preferredLanguage) ?? mailLanguages[0]
}

/** The three operations on `/password-reset`: ask for a code, confirm it, choose the new password. */
export function createPasswordResetRoutes({ requestResetCode, confirmResetCode, setNewPassword, clock }: PasswordResetRouteDependencies): Router {
    const passwordResetRoutes = Router()

    passwordResetRoutes.post('/password-reset/code-requests', async (request, response) => {
        const outcome = await requestResetCode({
            email: acceptedValueOf(createEmailAddress(request.body.email), 'email'),
            language: chooseMailLanguage(request),
        })
        if (!outcome.ok) return sendFailure(response, outcome.failure, clock.now())
        setPasswordResetCookie(response, outcome.value.resetToken)
        response.status(202).json({ resendAfterSeconds: secondsToWait(outcome.value.resendAllowedAt, clock.now()) })
    })

    passwordResetRoutes.post('/password-reset/code-confirmations', async (request, response) => {
        const resetToken = resetTokenOf(request)
        const outcome = await confirmResetCode({ resetToken, code: acceptedValueOf(readResetCode(request.body.code), 'code') })
        if (!outcome.ok) return sendFailure(response, outcome.failure, clock.now())
        // A code is only confirmed with its cookie: set again, it lives as long as the reset just written.
        if (resetToken !== undefined) setPasswordResetCookie(response, resetToken)
        response.status(204).end()
    })

    passwordResetRoutes.put('/password-reset/password', async (request, response) => {
        const outcome = await setNewPassword({
            resetToken: resetTokenOf(request),
            password: acceptedValueOf(createNewPassword(request.body.password), 'password'),
        })
        if (!outcome.ok) return sendFailure(response, outcome.failure, clock.now())
        clearPasswordResetCookie(response)
        response.status(204).end()
    })

    return passwordResetRoutes
}
