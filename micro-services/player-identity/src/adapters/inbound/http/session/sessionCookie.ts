import type { CookieOptions, Request, Response } from 'express'
import { SESSION_LIFETIME } from '../../../../domain/session/session.ts'
import { readSessionToken, type SessionToken } from '../../../../domain/session/sessionToken.ts'

/** `__Host-`: the browser accepts it only from HTTPS, on path `/` and without `Domain`, so no subdomain can set or read it. */
export const SESSION_COOKIE = '__Host-session'

/**
 * As the contract says: never readable from JavaScript, never sent over HTTP, never sent by another site.
 * Written in one literal, where the cookie is set, so code scanning sees `httpOnly` and `secure`.
 */
function sessionCookieOptions(maxAge?: number): CookieOptions {
    return { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge }
}

/** The cookie ends with the session: after seven days the browser forgets it and the database deletes the session. */
export function setSessionCookie(response: Response, sessionToken: SessionToken) {
    response.cookie(SESSION_COOKIE, sessionToken, sessionCookieOptions(SESSION_LIFETIME))
}

/** Same name and options as when it was set: otherwise the browser keeps the old cookie. */
export function clearSessionCookie(response: Response) {
    response.clearCookie(SESSION_COOKIE, sessionCookieOptions())
}

/** A missing cookie and one that is not a token are the same answer: no session. A wrong cookie never reaches the database. */
export function sessionTokenOf(request: Request): SessionToken | undefined {
    const rawToken: unknown = request.cookies?.[SESSION_COOKIE]
    if (typeof rawToken !== 'string') return undefined
    const sessionToken = readSessionToken(rawToken)
    return sessionToken.ok ? sessionToken.value : undefined
}
