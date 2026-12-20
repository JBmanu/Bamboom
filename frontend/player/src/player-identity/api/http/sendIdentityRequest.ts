import { awaitAsResult, runAsResult } from '../../errors/exceptionBoundary.ts'
import { failures } from '../../errors/failures.ts'
import { succeed, type Result } from '../../errors/result.ts'
import type { ConnectionFailure } from '../services/authService.ts'
import type { paths } from '../contract/identityApiContract.ts'

/** Where the identity API lives and how long to wait for it. `now` is injected so tests never need fake timers. */
export type IdentityConnection = {
    readonly apiBaseUrl: string
    readonly timeoutMs: number
    readonly now: () => number
    /** The language the person reads the app in, such as `it`, asked at each request: the service writes its mails in it. Empty if unknown. */
    readonly currentLanguage: () => string
}

/** One call to a route of the contract. A body, when present, travels as JSON. */
export type IdentityRequest = {
    readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE'
    readonly path: keyof paths
    readonly body?: unknown
}

/** What came back, before anyone decides whether it is a success or a failure. */
export type IdentityAnswer = {
    readonly status: number
    readonly body: unknown
    readonly retryAfter: string | null
    readonly receivedAt: number
}

const FIRST_SERVER_ERROR_STATUS = 500
const isTimeout = (cause: unknown) => cause instanceof DOMException && cause.name === 'TimeoutError'
const describeUnansweredRequest = (cause: unknown): ConnectionFailure => (isTimeout(cause) ? failures.requestTimeout : failures.networkUnreachable)

/** A body that is not JSON: an error page of a proxy is a server failure, anything else breaks the contract. */
const describeBodyOutsideContract = (status: number): ConnectionFailure =>
    status >= FIRST_SERVER_ERROR_STATUS ? failures.serverFailure : failures.unexpectedResponse

/** JSON both ways, in the language of the app; without one, the browser's own `Accept-Language` stays. */
function headersOf(connection: IdentityConnection, hasBody: boolean): Record<string, string> {
    const language = connection.currentLanguage()
    return {
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(language === '' ? {} : { 'Accept-Language': language })
    }
}

async function readJsonBody(response: Response): Promise<Result<unknown, ConnectionFailure>> {
    const read = await awaitAsResult(() => response.text(), describeUnansweredRequest)
    if (!read.ok || read.value === '') return read.ok ? succeed(undefined) : read
    return runAsResult(
        () => JSON.parse(read.value) as unknown,
        () => describeBodyOutsideContract(response.status)
    )
}

/**
 * Sends one request to the identity API and reads its answer. It never throws and never rejects:
 * no answer, an answer too late and a body that is not JSON all end as a ConnectionFailure.
 * Which statuses and bodies count as success is decided by each method of the adapter, not here.
 */
export async function sendIdentityRequest(
    connection: IdentityConnection,
    request: IdentityRequest
): Promise<Result<IdentityAnswer, ConnectionFailure>> {
    const hasBody = request.body !== undefined
    const sent = await awaitAsResult(
        () =>
            fetch(connection.apiBaseUrl + request.path, {
                method: request.method,
                headers: headersOf(connection, hasBody),
                body: hasBody ? JSON.stringify(request.body) : undefined,
                credentials: 'same-origin',
                signal: AbortSignal.timeout(connection.timeoutMs)
            }),
        describeUnansweredRequest
    )
    if (!sent.ok) return sent

    const receivedAt = connection.now()
    const body = await readJsonBody(sent.value)
    if (!body.ok) return body
    return succeed({ status: sent.value.status, body: body.value, retryAfter: sent.value.headers.get('Retry-After'), receivedAt })
}
