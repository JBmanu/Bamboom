// @vitest-environment node
import { HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createHttpGoogleProfileMethods } from '../../../../src/player-identity/api/http/httpGoogleProfileMethods.ts'
import { failures } from '../../../../src/player-identity/errors/failures.ts'
import { fail, succeed } from '../../../../src/player-identity/errors/result.ts'
import { validationMessageKeys } from '../../../../src/player-identity/schemas/validationMessageKeys.ts'
import { identityApi, identityApiServer, identityProblem, testConnection, useIdentityApiServer } from '../../../utils/identityApiServer.ts'

const GOOGLE_EMAIL = 'ada.google@example.com'
const GOOGLE_PROFILE = { username: 'ada_g' }
const ADA_FROM_GOOGLE = { username: 'ada_g', email: GOOGLE_EMAIL }

describe('createHttpGoogleProfileMethods', () => {
    useIdentityApiServer()
    const service = createHttpGoogleProfileMethods(testConnection)

    describe('continueWithGoogle', () => {
        it('given the trip to Google is not built yet, when the person continues with Google, then it ends as a server failure', async () => {
            expect(await service.continueWithGoogle()).toEqual(fail(failures.serverFailure))
        })
    })

    describe('fetchPendingGoogleProfile', () => {
        it('given a pending profile, when it is fetched, then it is that profile', async () => {
            identityApiServer.use(
                identityApi.get('/google/pending-profile', ({ response }) => response(200).json({ profile: { email: GOOGLE_EMAIL } }))
            )

            expect(await service.fetchPendingGoogleProfile()).toEqual(succeed({ email: GOOGLE_EMAIL }))
        })

        it('given nobody waiting, when the pending profile is fetched, then the answer is nobody, not a failure', async () => {
            identityApiServer.use(identityApi.get('/google/pending-profile', ({ response }) => response(200).json({ profile: null })))

            expect(await service.fetchPendingGoogleProfile()).toEqual(succeed(undefined))
        })

        it('given a profile without an email, when it is fetched, then it is an unexpected response', async () => {
            identityApiServer.use(identityApi.get('/google/pending-profile', ({ response }) => response.untyped(HttpResponse.json({ profile: {} }))))

            expect(await service.fetchPendingGoogleProfile()).toEqual(fail(failures.unexpectedResponse))
        })
    })

    describe('cancelGoogleProfile', () => {
        it('given a pending profile, when it is cancelled, then the answer is a success with nothing in it', async () => {
            identityApiServer.use(identityApi.delete('/google/pending-profile', ({ response }) => response(204).empty()))

            expect(await service.cancelGoogleProfile()).toEqual(succeed(undefined))
        })
    })

    describe('completeGoogleProfile', () => {
        it('given a free nickname, when the profile is completed, then the server receives it and answers with the new player', async () => {
            let receivedProfile: unknown
            identityApiServer.use(
                identityApi.post('/google/pending-profile/completion', async ({ request, response }) => {
                    receivedProfile = await request.json()
                    return response(201).json(ADA_FROM_GOOGLE)
                })
            )

            expect(await service.completeGoogleProfile(GOOGLE_PROFILE)).toEqual(succeed(ADA_FROM_GOOGLE))
            expect(receivedProfile).toEqual(GOOGLE_PROFILE)
        })

        it.each([
            [409, 'username-already-taken', failures.usernameAlreadyTaken],
            [401, 'session-expired', failures.sessionExpired]
        ] as const)(
            'given an answer %i with %s, when the profile is completed, then it ends as that failure',
            async (status, code, expectedFailure) => {
                identityApiServer.use(
                    identityApi.post('/google/pending-profile/completion', ({ response }) =>
                        response.untyped(HttpResponse.json(identityProblem(status, code), { status }))
                    )
                )

                expect(await service.completeGoogleProfile(GOOGLE_PROFILE)).toEqual(fail(expectedFailure))
            }
        )

        it('given a nickname that breaks a rule, when the profile is completed, then the failure is under the username field', async () => {
            identityApiServer.use(
                identityApi.post('/google/pending-profile/completion', ({ response }) =>
                    response(400).json({ ...identityProblem(400, 'invalid-input'), fields: { username: { rule: 'username-characters' } } })
                )
            )

            expect(await service.completeGoogleProfile(GOOGLE_PROFILE)).toEqual(
                fail({ kind: 'validation', fieldMessages: { username: { key: validationMessageKeys.usernameCharacters, values: {} } } })
            )
        })
    })
})
