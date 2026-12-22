import type { ClientRequest, IncomingMessage } from 'node:http'
import type { RequestHandler } from 'express'
import { createProxyMiddleware } from 'http-proxy-middleware'
import { sendUnlistedProblem } from '../problems/sendProblem.ts'

/** The public API of player-identity: its contract, its cookies and their `Path` all use this prefix. */
export const IDENTITY_API_PATH = '/api/identity'

/** The prefix as a whole segment: a plain string filter would also forward `/api/identityx`. */
const isIdentityApiPath = (path: string) => path === IDENTITY_API_PATH || path.startsWith(`${IDENTITY_API_PATH}/`)

/**
 * Adds the address the gateway was called from (nginx) after the ones already written, as every proxy does: the service
 * then counts two proxies in front of it. The `xfwd` option of the library only writes the header when it is missing.
 */
function addCallerToForwardedFor(proxyRequest: ClientRequest, request: IncomingMessage) {
    const caller = request.socket.remoteAddress
    if (caller === undefined) return
    const forwardedFor = request.headers['x-forwarded-for']
    const earlierAddresses = Array.isArray(forwardedFor) ? forwardedFor.join(', ') : forwardedFor
    proxyRequest.setHeader('x-forwarded-for', earlierAddresses ? `${earlierAddresses}, ${caller}` : caller)
}

/**
 * Forwards `/api/identity/**` with the whole path: mounted with `app.use(path, …)` Express would strip the prefix,
 * and the reset cookie (`Path=/api/identity/password-reset`) would no longer match.
 */
export function forwardIdentityApi(playerIdentityUrl: string): RequestHandler {
    return createProxyMiddleware({
        target: playerIdentityUrl,
        pathFilter: isIdentityApiPath,
        on: {
            proxyReq: addCallerToForwardedFor,
            error: (_error, _request, response) => {
                // A socket instead of a response only happens on WebSocket upgrades, which this API never asks for.
                if ('status' in response) sendUnlistedProblem(response, 502)
            },
        },
    })
}
