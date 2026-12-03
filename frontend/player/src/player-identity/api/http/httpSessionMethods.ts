import { failures } from '../../errors/failures.ts'
import { fail, succeed } from '../../errors/result.ts'
import type { AuthService } from '../services/authService.ts'
import { readFailure } from './readFailure.ts'
import { readPlayer } from './readPlayer.ts'
import { type IdentityConnection, sendIdentityRequest } from './sendIdentityRequest.ts'

const readSignedInPlayer = (body: unknown) => (typeof body === 'object' && body !== null && 'player' in body ? body.player : undefined)

/** Who is signed in, signing in and out, and registering, through the routes `/session` and `/accounts` of the contract. */
export function createHttpSessionMethods(connection: IdentityConnection): Pick<AuthService, 'fetchCurrentPlayer' | 'logIn' | 'logOut' | 'register'> {
    return {
        async fetchCurrentPlayer() {
            const answer = await sendIdentityRequest(connection, { method: 'GET', path: '/session' })
            if (!answer.ok) return answer
            if (answer.value.status === 200) {
                const signedInPlayer = readSignedInPlayer(answer.value.body)
                if (signedInPlayer === null) return succeed(undefined)
                const player = readPlayer(signedInPlayer)
                if (player !== undefined) return succeed(player)
            }
            return fail(readFailure(answer.value, { failures: [] }))
        },

        async logIn(credentials) {
            const answer = await sendIdentityRequest(connection, {
                method: 'POST',
                path: '/session',
                body: credentials
            })
            if (!answer.ok) return answer
            const player = answer.value.status === 200 ? readPlayer(answer.value.body) : undefined
            if (player !== undefined) return succeed(player)
            return fail(
                readFailure(answer.value, {
                    failures: [failures.invalidCredentials, failures.tooManyAttempts]
                })
            )
        },

        async logOut() {
            const answer = await sendIdentityRequest(connection, { method: 'DELETE', path: '/session' })
            if (!answer.ok) return answer
            if (answer.value.status === 204) return succeed(undefined)
            return fail(readFailure(answer.value, { failures: [] }))
        },

        async register(registration) {
            const answer = await sendIdentityRequest(connection, { method: 'POST', path: '/accounts', body: registration })
            if (!answer.ok) return answer
            const player = answer.value.status === 201 ? readPlayer(answer.value.body) : undefined
            if (player !== undefined) return succeed(player)

            return fail(
                readFailure(answer.value, {
                    failures: [failures.emailAlreadyRegistered, failures.usernameAlreadyTaken, failures.passwordTooCommon, failures.tooManyAttempts],
                    formFields: ['username', 'email', 'password']
                })
            )
        }
    }
}
