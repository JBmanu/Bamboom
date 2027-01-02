import type request from 'supertest'

/** The `Set-Cookie` line of one cookie, if the answer sets it. */
export function setCookieLineOf(answer: request.Response, cookieName: string): string | undefined {
    const setCookieLines: string[] = [answer.headers['set-cookie'] ?? []].flat()
    return setCookieLines.find((setCookieLine) => setCookieLine.startsWith(`${cookieName}=`))
}

/**
 * The attributes of one `Set-Cookie` line, without its name and value. Checking them one by one in the whole line
 * passed by chance: `__Secure-password-reset` contains `Secure`, and `Path=/api/…` contains `Path=/`.
 */
export function attributesOfSetCookie(setCookieLine: string | undefined): string[] {
    return (setCookieLine ?? '').split('; ').slice(1)
}
