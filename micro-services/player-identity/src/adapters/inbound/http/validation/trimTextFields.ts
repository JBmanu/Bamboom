import type { RequestHandler } from 'express'

/** The contract removes the spaces around these fields; a password keeps them, they are part of it. */
const TRIMMED_FIELDS = ['email', 'username', 'code']

/** Runs before the validator, so `" ada "` is checked, and reaches the routes, as `"ada"`. */
export const trimTextFields: RequestHandler = (request, _response, next) => {
    const body: unknown = request.body
    if (typeof body === 'object' && body !== null) {
        const fields = body as Record<string, unknown>
        for (const field of TRIMMED_FIELDS) {
            const value = fields[field]
            if (typeof value === 'string') fields[field] = value.trim()
        }
    }
    next()
}
