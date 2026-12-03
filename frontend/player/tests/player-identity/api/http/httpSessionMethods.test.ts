// @vitest-environment node
import { HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createHttpSessionMethods } from '../../../../src/player-identity/api/http/httpSessionMethods.ts'
import { failures, tooManyAttemptsUntil } from '../../../../src/player-identity/errors/failures.ts'
import { fail, succeed } from '../../../../src/player-identity/errors/result.ts'
import { validationMessageKeys } from '../../../../src/player-identity/schemas/validationMessageKeys.ts'
import { ANSWER_RECEIVED_AT, identityApi, identityApiServer, testConnection, useIdentityApiServer } from '../../../utils/identityApiServer.ts'

const ADA = { username: 'ada', email: 'ada@example.com' }
const ADA_CREDENTIALS = { email: 'ada@example.com', password: 'correct-horse-9' }
const ADA_REGISTRATION = { username: 'ada', ...ADA_CREDENTIALS }

const problem = <const Code extends string>(status: number, code: Code) => ({ type: 'about:blank', title: code, status, code })

describe('createHttpSessionMethods', () => {
    useIdentityApiServer()
    const service = createHttpSessionMethods(testConnection)

    describe('fetchCurrentPlayer', () => {
        it('given a signed-in player, when the current player is fetched, then it is that player', async () => {
            identityApiServer.use(identityApi.get('/session', ({ response }) => response(200).json({ player: ADA })))

            expect(await service.fetchCurrentPlayer()).toEqual(succeed(ADA))
        })

        it('given nobody signed in, when the current player is fetched, then the answer is nobody, not a failure', async () => {
            identityApiServer.use(identityApi.get('/session', ({ response }) => response(200).json({ player: null })))

            expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
        })

        it('given a player without an email, when the current player is fetched, then it is an unexpected response', async () => {
            identityApiServer.use(identityApi.get('/session', ({ response }) => response.untyped(HttpResponse.json({ player: { username: 'ada' } }))))

            expect(await service.fetchCurrentPlayer()).toEqual(fail(failures.unexpectedResponse))
        })

        it('given the network is down, when the current player is fetched, then the failure of the transport comes back unchanged', async () => {
            identityApiServer.use(identityApi.get('/session', () => HttpResponse.error()))

            expect(await service.fetchCurrentPlayer()).toEqual(fail(failures.networkUnreachable))
        })
    })

    describe('logIn', () => {
        it('given the right credentials, when the person logs in, then the server receives them and answers with the player', async () => {
            let receivedCredentials: unknown
            identityApiServer.use(
                identityApi.post('/session', async ({ request, response }) => {
                    receivedCredentials = await request.json()
                    return response(200).json(ADA)
                })
            )

            expect(await service.logIn(ADA_CREDENTIALS)).toEqual(succeed(ADA))
            expect(receivedCredentials).toEqual(ADA_CREDENTIALS)
        })

        it('given wrong credentials, when the person logs in, then it ends as invalid credentials', async () => {
            identityApiServer.use(identityApi.post('/session', ({ response }) => response(401).json(problem(401, 'invalid-credentials'))))

            expect(await service.logIn(ADA_CREDENTIALS)).toEqual(fail(failures.invalidCredentials))
        })

        it('given a blocked email, when the person logs in, then the refusal carries the moment the block ends', async () => {
            identityApiServer.use(
                identityApi.post('/session', ({ response }) =>
                    response(429).json(problem(429, 'too-many-attempts'), { headers: { 'Retry-After': '30' } })
                )
            )

            expect(await service.logIn(ADA_CREDENTIALS)).toEqual(fail(tooManyAttemptsUntil(ANSWER_RECEIVED_AT + 30_000)))
        })

        it('given invalid input, when the person logs in, then it is an unexpected response because the form has already checked it', async () => {
            identityApiServer.use(
                identityApi.post('/session', ({ response }) =>
                    response(400).json({ ...problem(400, 'invalid-input'), fields: { email: { rule: 'email-invalid' } } })
                )
            )

            expect(await service.logIn(ADA_CREDENTIALS)).toEqual(fail(failures.unexpectedResponse))
        })
    })

    describe('logOut', () => {
        it('given a session, when the person logs out, then the answer is a success with nothing in it', async () => {
            identityApiServer.use(identityApi.delete('/session', ({ response }) => response(204).empty()))

            expect(await service.logOut()).toEqual(succeed(undefined))
        })

        it('given the server fails, when the person logs out, then it ends as a server failure', async () => {
            identityApiServer.use(identityApi.delete('/session', ({ response }) => response(500).json(problem(500, 'server-failure'))))

            expect(await service.logOut()).toEqual(fail(failures.serverFailure))
        })
    })

    describe('register', () => {
        it('given a free email and username, when the person registers, then the server receives the registration and answers with the new player', async () => {
            let receivedRegistration: unknown
            identityApiServer.use(
                identityApi.post('/accounts', async ({ request, response }) => {
                    receivedRegistration = await request.json()
                    return response(201).json(ADA)
                })
            )

            expect(await service.register(ADA_REGISTRATION)).toEqual(succeed(ADA))
            expect(receivedRegistration).toEqual(ADA_REGISTRATION)
        })

        it.each([
            [409, 'email-already-registered', failures.emailAlreadyRegistered],
            [409, 'username-already-taken', failures.usernameAlreadyTaken],
            [422, 'password-too-common', failures.passwordTooCommon]
        ] as const)('given an answer %i with %s, when the person registers, then it ends as that failure', async (status, code, expectedFailure) => {
            identityApiServer.use(
                identityApi.post('/accounts', ({ response }) => response.untyped(HttpResponse.json(problem(status, code), { status })))
            )

            expect(await service.register(ADA_REGISTRATION)).toEqual(fail(expectedFailure))
        })

        it('given a username that breaks a rule, when the person registers, then the failure is under the username field', async () => {
            identityApiServer.use(
                identityApi.post('/accounts', ({ response }) =>
                    response(400).json({
                        ...problem(400, 'invalid-input'),
                        fields: { username: { rule: 'username-too-short', limits: { minimum: 3 } } }
                    })
                )
            )

            expect(await service.register(ADA_REGISTRATION)).toEqual(
                fail({ kind: 'validation', fieldMessages: { username: { key: validationMessageKeys.usernameTooShort, values: { minimum: 3 } } } })
            )
        })

        it('given a blocked email, when the person registers, then the refusal carries the moment the block ends', async () => {
            identityApiServer.use(
                identityApi.post('/accounts', ({ response }) =>
                    response(429).json(problem(429, 'too-many-attempts'), { headers: { 'Retry-After': '60' } })
                )
            )

            expect(await service.register(ADA_REGISTRATION)).toEqual(fail(tooManyAttemptsUntil(ANSWER_RECEIVED_AT + 60_000)))
        })
    })
})
