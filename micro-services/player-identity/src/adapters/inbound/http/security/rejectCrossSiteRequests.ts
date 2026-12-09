import type { Request, RequestHandler } from 'express'
import { sendProblem } from '../problems/sendProblem.ts'

const METHODS_THAT_ONLY_READ = new Set(['GET', 'HEAD', 'OPTIONS'])

/** `Sec-Fetch-Site` decides when the browser sends it; otherwise `Origin`. A request with neither does not come from a browser. */
function comesFromAnotherSite(request: Request, publicOrigin: string) {
    const fetchSite = request.get('Sec-Fetch-Site')
    if (fetchSite !== undefined) return fetchSite !== 'same-origin'
    const origin = request.get('Origin')
    return origin !== undefined && origin !== publicOrigin
}

/**
 * Second defence against cross-site request forgery, behind the `SameSite=Strict` cookies: a request that changes data
 * and comes from another site is refused before its body is read.
 */
export function rejectCrossSiteRequests(publicOrigin: string): RequestHandler {
    return (request, response, next) => {
        if (METHODS_THAT_ONLY_READ.has(request.method) || !comesFromAnotherSite(request, publicOrigin)) return next()
        sendProblem(response, 'cross-site-request')
    }
}
