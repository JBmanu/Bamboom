// @vitest-environment node
import { delay, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { failures } from '../../../../src/player-identity/errors/failures.ts'
import { fail, succeed } from '../../../../src/player-identity/errors/result.ts'
import { sendIdentityRequest } from '../../../../src/player-identity/api/http/sendIdentityRequest.ts'
import { ANSWER_RECEIVED_AT, identityApi, identityApiServer, testConnection, useIdentityApiServer } from '../../../utils/identityApiServer.ts'

const ADA = { username: 'ada', email: 'ada@example.com' }
const ADA_CREDENTIALS = { email: 'ada@example.com', password: 'correct-horse-9' }

describe('sendIdentityRequest', () => {
    useIdentityApiServer()

    it('given the server answers with JSON, when a request is sent, then the answer carries its status, its body and the moment it arrived', async () => {
        identityApiServer.use(identityApi.get('/session', ({ response }) => response(200).json({ player: ADA })))

        expect(await sendIdentityRequest(testConnection, { method: 'GET', path: '/session' })).toEqual(
            succeed({ status: 200, body: { player: ADA }, retryAfter: null, receivedAt: ANSWER_RECEIVED_AT })
        )
    })

    it('given a body, when a request is sent, then the server receives it as JSON with the method of the route', async () => {
        let receivedRequest: Request | undefined
        identityApiServer.use(
            identityApi.post('/session', ({ request, response }) => {
                receivedRequest = request
                return response(200).json(ADA)
            })
        )

        await sendIdentityRequest(testConnection, { method: 'POST', path: '/session', body: ADA_CREDENTIALS })

        expect(receivedRequest?.method).toBe('POST')
        expect(receivedRequest?.headers.get('Content-Type')).toBe('application/json')
        expect(await receivedRequest?.json()).toEqual(ADA_CREDENTIALS)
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
