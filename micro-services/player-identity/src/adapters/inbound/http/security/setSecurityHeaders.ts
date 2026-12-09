import type { RequestHandler } from 'express'

/** No answer is ever cached (they carry sessions), and browsers never guess a content type other than the declared one. */
export const setSecurityHeaders: RequestHandler = (_request, response, next) => {
    response.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    next()
}
