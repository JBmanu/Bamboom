import { Router } from 'express'
import type { FetchCurrentPlayer, LogIn, LogOut, Register } from '../../../../application/ports/inbound/accountUseCases.ts'
import type { Clock } from '../../../../application/ports/outbound/technicalPorts.ts'
import { createEmailAddress } from '../../../../domain/account/emailAddress.ts'
import { createNewPassword } from '../../../../domain/account/newPassword.ts'
import { createTypedPassword } from '../../../../domain/account/typedPassword.ts'
import { createUsername } from '../../../../domain/account/username.ts'
import { sendFailure } from '../problems/sendFailure.ts'
import { type IpLimits, limitFailedRequestsPerIp, limitRequestsPerIp } from '../security/limitRequestsPerIp.ts'
import { clearSessionCookie, sessionTokenOf, setSessionCookie } from '../session/sessionCookie.ts'
import { acceptedValueOf } from './acceptedValueOf.ts'

export type AccountRouteDependencies = Readonly<{
    register: Register
    logIn: LogIn
    fetchCurrentPlayer: FetchCurrentPlayer
    logOut: LogOut
    /** For `Retry-After`: the seconds are counted from the same clock as the block. */
    clock: Clock
    /** Per IP, before the use case runs: on top of the 10 failed log-ins of one email. */
    ipLimits: IpLimits
}>

/** `POST /accounts` and the three operations on `/session`. */
export function createAccountRoutes({ register, logIn, fetchCurrentPlayer, logOut, clock, ipLimits }: AccountRouteDependencies): Router {
    const accountRoutes = Router()

    accountRoutes.post('/accounts', limitRequestsPerIp(ipLimits.registrations), async (request, response) => {
        const outcome = await register({
            email: acceptedValueOf(createEmailAddress(request.body.email), 'email'),
            username: acceptedValueOf(createUsername(request.body.username), 'username'),
            password: acceptedValueOf(createNewPassword(request.body.password), 'password'),
        })
        if (!outcome.ok) return sendFailure(response, outcome.failure, clock.now())
        setSessionCookie(response, outcome.value.sessionToken)
        response.status(201).json(outcome.value.player)
    })

    accountRoutes.post('/session', limitFailedRequestsPerIp(ipLimits.failedLogIns), async (request, response) => {
        const outcome = await logIn({
            email: acceptedValueOf(createEmailAddress(request.body.email), 'email'),
            password: acceptedValueOf(createTypedPassword(request.body.password), 'password'),
        })
        if (!outcome.ok) return sendFailure(response, outcome.failure, clock.now())
        setSessionCookie(response, outcome.value.sessionToken)
        response.json(outcome.value.player)
    })

    accountRoutes.get('/session', async (request, response) => {
        const player = await fetchCurrentPlayer(sessionTokenOf(request))
        response.json({ player: player ?? null })
    })

    accountRoutes.delete('/session', async (request, response) => {
        await logOut(sessionTokenOf(request))
        clearSessionCookie(response)
        response.status(204).end()
    })

    return accountRoutes
}
