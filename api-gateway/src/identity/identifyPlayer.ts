import cookieParser from 'cookie-parser'
import type { RequestHandler } from 'express'
import { sendProblem, sendUnlistedProblem } from '../problems/sendProblem.ts'

/** Written as in the contract of player-identity, which owns the cookie. */
export const SESSION_COOKIE = '__Host-session'
/** What the other services read to know the player: only the gateway may write it. */
export const PLAYER_ID_HEADER = 'x-player-id'
/** Longer than this, player-identity is in trouble: the player gets an error instead of a page that hangs. */
const INTROSPECTION_TIMEOUT_MS = 2_000

/** Whatever a client sends as `X-Player-Id` is dropped before any route: nobody can pass for another player. */
export const removeForgedPlayerId: RequestHandler = (request, _response, next) => {
    delete request.headers[PLAYER_ID_HEADER]
    next()
}

/** What the internal port answers, read without trusting it: anything else is a fault of the service. */
async function readPlayerId(answer: Response): Promise<string | undefined> {
    const body: unknown = await answer.json()
    const playerId = typeof body === 'object' && body !== null && 'playerId' in body ? body.playerId : undefined
    return typeof playerId === 'string' && playerId !== '' ? playerId : undefined
}

/**
 * For the routes of the other services: asks the internal port of player-identity who owns the session cookie and
 * writes the answer in `X-Player-Id`. Only the session cookie leaves the gateway; a request without it never reaches
 * player-identity. No route uses it yet: `lobby-match` will be the first.
 */
export function createIdentifyPlayer(playerIdentityInternalUrl: string): RequestHandler[] {
    const currentPlayerUrl = new URL('/internal/current-player', playerIdentityInternalUrl)
    const identifyPlayer: RequestHandler = async (request, response, next) => {
        const sessionToken: unknown = request.cookies?.[SESSION_COOKIE]
        if (typeof sessionToken !== 'string' || sessionToken === '') return sendProblem(response, 'session-expired')
        try {
            const answer = await fetch(currentPlayerUrl, {
                headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(sessionToken)}` },
                signal: AbortSignal.timeout(INTROSPECTION_TIMEOUT_MS),
            })
            if (answer.status === 401) return sendProblem(response, 'session-expired')
            const playerId = answer.ok ? await readPlayerId(answer) : undefined
            if (playerId === undefined) return sendUnlistedProblem(response, 502)
            request.headers[PLAYER_ID_HEADER] = playerId
            next()
        } catch {
            sendUnlistedProblem(response, 502)
        }
    }
    return [cookieParser(), identifyPlayer]
}
