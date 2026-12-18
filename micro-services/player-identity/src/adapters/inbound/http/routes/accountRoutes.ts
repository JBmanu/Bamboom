import { Router } from 'express'
import type { FetchCurrentPlayer, LogIn, LogOut, Register } from '../../../../application/ports/inbound/accountUseCases.ts'
import type { Clock } from '../../../../application/ports/outbound/technicalPorts.ts'
import { createEmailAddress } from '../../../../domain/account/emailAddress.ts'
import { createNewPassword } from '../../../../domain/account/newPassword.ts'
import { createTypedPassword } from '../../../../domain/account/typedPassword.ts'
import { createUsername } from '../../../../domain/account/username.ts'
import { secondsToWait } from '../../../../domain/attempt-limits/attemptWindow.ts'
import { failures } from '../../../../domain/shared/errors/failures.ts'
import type { Result } from '../../../../domain/shared/errors/result.ts'
import { sendProblem } from '../problems/sendProblem.ts'
import { clearSessionCookie, sessionTokenOf, setSessionCookie } from '../session/sessionCookie.ts'

export type AccountRouteDependencies = Readonly<{
    register: Register
    logIn: LogIn
    fetchCurrentPlayer: FetchCurrentPlayer
    logOut: LogOut
    /** For `Retry-After`: the seconds are counted from the same clock as the block. */
    clock: Clock
}>

/**
 * The validator of the contract has already refused every invalid field, and a guard keeps its rules equal to the
 * domain's: a value refused here is a bug, so it is thrown and answered `server-failure`.
 */
function acceptedValueOf<Value>(outcome: Result<Value, unknown>, field: string): Value {
    if (!outcome.ok) throw new Error(`the contract accepted a ${field} that the domain refuses: ${String(outcome.failure)}`)
    return outcome.value
}

/** `POST /accounts` and the three operations on `/session`. */
export function createAccountRoutes({ register, logIn, fetchCurrentPlayer, logOut, clock }: AccountRouteDependencies): Router {
    const accountRoutes = Router()

    accountRoutes.post('/accounts', async (request, response) => {
        const outcome = await register({
            email: acceptedValueOf(createEmailAddress(request.body.email), 'email'),
            username: acceptedValueOf(createUsername(request.body.username), 'username'),
            password: acceptedValueOf(createNewPassword(request.body.password), 'password'),
        })
        if (!outcome.ok) return sendProblem(response, outcome.failure.code)
        setSessionCookie(response, outcome.value.sessionToken)
        response.status(201).json(outcome.value.player)
    })

    accountRoutes.post('/session', async (request, response) => {
        const outcome = await logIn({
            email: acceptedValueOf(createEmailAddress(request.body.email), 'email'),
            password: acceptedValueOf(createTypedPassword(request.body.password), 'password'),
        })
        if (outcome.ok) {
            setSessionCookie(response, outcome.value.sessionToken)
            return response.json(outcome.value.player)
        }
        if (outcome.failure.code === failures.tooManyAttempts.code) {
            response.set('Retry-After', String(secondsToWait(outcome.failure.retryAllowedAt, clock.now())))
        }
        sendProblem(response, outcome.failure.code)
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
