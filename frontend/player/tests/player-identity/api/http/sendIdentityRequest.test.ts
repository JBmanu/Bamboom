// @vitest-environment node
import { delay, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { failures } from '../../../../src/player-identity/errors/failures.ts'
import { fail, succeed } from '../../../../src/player-identity/errors/result.ts'
import { sendIdentityRequest } from '../../../../src/player-identity/api/http/sendIdentityRequest.ts'
import { ANSWER_RECEIVED_AT, identityApi, identityApiServer, testConnection, useIdentityApiServer } from '../../../utils/identityApiServer.ts'
import { ADA_CREDENTIALS, ADA_PLAYER } from '../../../utils/testAccounts.ts'

describe('sendIdentityRequest', () => {
    useIdentityApiServer()

    it('given the server answers with JSON, when a request is sent, then the answer carries its status, its body and the moment it arrived', async () => {
        identityApiServer.use(identityApi.get('/session', ({ response }) => response(200).json({ player: ADA_PLAYER })))

        expect(await sendIdentityRequest(testConnection, { method: 'GET', path: '/session' })).toEqual(
            succeed({ status: 200, body: { player: ADA_PLAYER }, retryAfter: null, receivedAt: ANSWER_RECEIVED_AT })
        )
    })

    it('given a body, when a request is sent, then the server receives it as JSON with the method of the route', async () => {
        let receivedRequest: Request | undefined
        identityApiServer.use(
            identityApi.post('/session', ({ request, response }) => {
                receivedRequest = request
                return response(200).json(ADA_PLAYER)
            })
        )

        await sendIdentityRequest(testConnection, { method: 'POST', path: '/session', body: ADA_CREDENTIALS })

        expect(receivedRequest?.method).toBe('POST')
        expect(receivedRequest?.headers.get('Content-Type')).toBe('application/json')
        expect(await receivedRequest?.json()).toEqual(ADA_CREDENTIALS)
    })

    it('given the app read in Italian, when a request is sent, then it asks for Italian in Accept-Language', async () => {
        let receivedRequest: Request | undefined
        identityApiServer.use(
            identityApi.post('/password-reset/code-requests', ({ request, response }) => {
                receivedRequest = request
                return response(202).json({ resendAfterSeconds: 60 })
            })
        )

        await sendIdentityRequest(
            { ...testConnection, currentLanguage: () => 'it' },
            { method: 'POST', path: '/password-reset/code-requests', body: { email: ADA_CREDENTIALS.email } }
        )

        expect(receivedRequest?.headers.get('Accept-Language')).toBe('it')
    })

    it('given the language changed between two requests, when the second is sent, then it carries the new language', async () => {
        const askedLanguages: (string | null)[] = []
        identityApiServer.use(
            identityApi.get('/session', ({ request, response }) => {
                askedLanguages.push(request.headers.get('Accept-Language'))
                return response(200).json({ player: null })
            })
        )
        let appLanguage = 'en'
        const connection = { ...testConnection, currentLanguage: () => appLanguage }

        await sendIdentityRequest(connection, { method: 'GET', path: '/session' })
        appLanguage = 'it'
        await sendIdentityRequest(connection, { method: 'GET', path: '/session' })

        expect(askedLanguages).toEqual(['en', 'it'])
    })

    it('given no language of the app, when a request is sent, then the default of the fetch stays', async () => {
        let receivedRequest: Request | undefined
        identityApiServer.use(
            identityApi.get('/session', ({ request, response }) => {
                receivedRequest = request
                return response(200).json({ player: null })
            })
        )

        await sendIdentityRequest({ ...testConnection, currentLanguage: () => '' }, { method: 'GET', path: '/session' })

        // Node's fetch sends `*`, a browser its own languages: in both, never an empty header.
        expect(receivedRequest?.headers.get('Accept-Language')).toBe('*')
    })

    it('given an answer with no content, when a request is sent, then its body is undefined', async () => {
        identityApiServer.use(identityApi.delete('/session', ({ response }) => response(204).empty()))

        expect(await sendIdentityRequest(testConnection, { method: 'DELETE', path: '/session' })).toEqual(
            succeed({ status: 204, body: undefined, retryAfter: null, receivedAt: ANSWER_RECEIVED_AT })
        )
    })

    it('given an answer with Retry-After, when a request is sent, then the answer carries the header as it came', async () => {
        identityApiServer.use(
            identityApi.post('/session', ({ response }) =>
                response(429).json(
                    { type: 'about:blank', title: 'Too many attempts', status: 429, code: 'too-many-attempts' },
                    { headers: { 'Retry-After': '30' } }
                )
            )
        )

        const answer = await sendIdentityRequest(testConnection, { method: 'POST', path: '/session', body: ADA_CREDENTIALS })

        expect(answer.ok && answer.value.retryAfter).toBe('30')
    })

    it('given the network is down, when a request is sent, then it ends as network unreachable', async () => {
        identityApiServer.use(identityApi.get('/session', () => HttpResponse.error()))

        expect(await sendIdentityRequest(testConnection, { method: 'GET', path: '/session' })).toEqual(fail(failures.networkUnreachable))
    })

    it('given the server does not answer in time, when a request is sent, then it ends as request timeout', async () => {
        identityApiServer.use(
            identityApi.get('/session', async ({ response }) => {
                await delay('infinite')
                return response(200).json({ player: null })
            })
        )

        expect(await sendIdentityRequest({ ...testConnection, timeoutMs: 20 }, { method: 'GET', path: '/session' })).toEqual(
            fail(failures.requestTimeout)
        )
    })

    it.each([
        [
            'an HTML page with a success status, as the fallback of a static server',
            200,
            'text/html',
            '<!doctype html><title>Bamboom</title>',
            failures.unexpectedResponse
        ],
        ['an HTML error page of a proxy', 502, 'text/html', '<html>Bad Gateway</html>', failures.serverFailure],
        ['JSON that cannot be read', 200, 'application/json', '{"player":', failures.unexpectedResponse]
    ])('given %s, when a request is sent, then it ends as the matching failure', async (_case, status, contentType, text, expectedFailure) => {
        identityApiServer.use(
            identityApi.get('/session', ({ response }) =>
                response.untyped(new HttpResponse(text, { status, headers: { 'Content-Type': contentType } }))
            )
        )

        expect(await sendIdentityRequest(testConnection, { method: 'GET', path: '/session' })).toEqual(fail(expectedFailure))
    })
})
