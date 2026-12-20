import type { CookieOptions, Request, Response } from 'express'
import { PASSWORD_RESET_KEPT_FOR } from '../../../../domain/password-reset/passwordReset.ts'
import { type ResetToken, readResetToken } from '../../../../domain/password-reset/resetToken.ts'

/** `__Secure-`: the browser accepts it only over HTTPS. Not `__Host-`, which would force `Path=/`. */
export const PASSWORD_RESET_COOKIE = '__Secure-password-reset'

/**
 * As the contract says. The path keeps the cookie away from every other request, the session ones included;
 * it is written out because the app mounts the routes under `/api/identity`.
 */
const PASSWORD_RESET_COOKIE_OPTIONS: CookieOptions = { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/identity/password-reset' }

/** Lives as long as the reset in the database, from the last request or confirmation: the domain decides the shorter times. */
export function setPasswordResetCookie(response: Response, resetToken: ResetToken) {
    response.cookie(PASSWORD_RESET_COOKIE, resetToken, { ...PASSWORD_RESET_COOKIE_OPTIONS, maxAge: PASSWORD_RESET_KEPT_FOR })
}

/** Same name and options as when it was set: otherwise the browser keeps the old cookie. */
export function clearPasswordResetCookie(response: Response) {
    response.clearCookie(PASSWORD_RESET_COOKIE, PASSWORD_RESET_COOKIE_OPTIONS)
}

/** A missing cookie and one that is not a token are the same: no reset. A wrong cookie never reaches the database. */
export function resetTokenOf(request: Request): ResetToken | undefined {
    const rawToken: unknown = request.cookies?.[PASSWORD_RESET_COOKIE]
    if (typeof rawToken !== 'string') return undefined
    const resetToken = readResetToken(rawToken)
    return resetToken.ok ? resetToken.value : undefined
}
