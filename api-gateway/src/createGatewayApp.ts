import express, { type Express } from 'express'
import { forwardIdentityApi } from './identity/forwardIdentityApi.ts'
import { removeForgedPlayerId } from './identity/identifyPlayer.ts'
import { sendUnlistedProblem } from './problems/sendProblem.ts'

export type GatewayDependencies = Readonly<{
    /** The public port of player-identity, inside the network of the services. */
    playerIdentityUrl: string
}>

/**
 * The single entry point behind nginx. Nothing reads the body before the proxy, so it reaches the service untouched.
 * Each service joins with its own prefix and, when it needs to know the player, `createIdentifyPlayer` in front.
 */
export function createGatewayApp({ playerIdentityUrl }: GatewayDependencies): Express {
    const app = express()
    app.disable('x-powered-by')
    app.use(removeForgedPlayerId)
    app.get('/health', (_request, response) => {
        response.json({ status: 'up' })
    })
    app.use(forwardIdentityApi(playerIdentityUrl))
    app.use((_request, response) => sendUnlistedProblem(response, 404))
    return app
}
