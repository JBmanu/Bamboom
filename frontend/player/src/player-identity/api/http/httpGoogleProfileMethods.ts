import { failures } from '../../errors/failures.ts'
import { fail, succeed } from '../../errors/result.ts'
import type { AuthService, PendingGoogleProfile } from '../services/authService.ts'
import { readFailure } from './readFailure.ts'
import { readPlayer } from './readPlayer.ts'
import { sendIdentityRequest, type IdentityConnection } from './sendIdentityRequest.ts'

/** `null` means nobody is waiting; `undefined` means the body is not the one of the contract. */
function readPendingGoogleProfile(body: unknown): PendingGoogleProfile | null | undefined {
    if (typeof body !== 'object' || body === null || !('profile' in body)) return undefined
    if (body.profile === null) return null
    const { email } = (body.profile ?? {}) as Record<string, unknown>
    return typeof email === 'string' ? { email } : undefined
}

/** The Google profile waiting for a nickname, through the routes under `/google/pending-profile` of the contract. */
export function createHttpGoogleProfileMethods(
    connection: IdentityConnection
): Pick<AuthService, 'continueWithGoogle' | 'fetchPendingGoogleProfile' | 'cancelGoogleProfile' | 'completeGoogleProfile'> {
    return {
        /**
         * Not there yet: the trip to Google (redirect, OAuth state, PKCE) arrives with its own feature, which also changes
         * the shape of this method. Until then the adapter is never wired into the app, so nobody sees this answer.
         */
        continueWithGoogle: () => Promise.resolve(fail(failures.serverFailure)),

        async fetchPendingGoogleProfile() {
            const answer = await sendIdentityRequest(connection, { method: 'GET', path: '/google/pending-profile' })
            if (!answer.ok) return answer
            const pendingProfile = answer.value.status === 200 ? readPendingGoogleProfile(answer.value.body) : undefined
            if (pendingProfile === null) return succeed(undefined)
            if (pendingProfile !== undefined) return succeed(pendingProfile)

            return fail(readFailure(answer.value, { failures: [] }))
        },

        async cancelGoogleProfile() {
            // Route: DELETE /google/pending-profile. Success: 204. Failures: empty list.
            const answer = await sendIdentityRequest(connection, { method: 'DELETE', path: '/google/pending-profile' })
            if (!answer.ok) return answer
            if (answer.value.status === 204) return succeed(undefined)

            return fail(readFailure(answer.value, { failures: [] }))
        },

        async completeGoogleProfile(googleProfile) {
            const answer = await sendIdentityRequest(connection, { method: 'POST', path: '/google/pending-profile/completion', body: googleProfile })
            if (!answer.ok) return answer

            const player = answer.value.status === 201 ? readPlayer(answer.value.body) : undefined
            if (player !== undefined) return succeed(player)

            return fail(
                readFailure(answer.value, {
                    failures: [failures.usernameAlreadyTaken, failures.sessionExpired],
                    formFields: ['username']
                })
            )
        }
    }
}
