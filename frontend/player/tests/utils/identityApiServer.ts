import { setupServer } from 'msw/node'
import { createOpenApiHttp } from 'openapi-msw'
import { afterAll, afterEach, beforeAll } from 'vitest'
import type { paths } from '../../src/player-identity/api/contract/identityApiContract.ts'
import type { IdentityConnection } from '../../src/player-identity/api/http/sendIdentityRequest.ts'

/** An absolute address: Node's fetch, unlike the browser's, cannot resolve `/api/identity` on its own. */
export const IDENTITY_API_BASE_URL = 'http://identity.test/api/identity'
/** The moment every answer arrives in the tests: the injected clock never moves. */
export const ANSWER_RECEIVED_AT = Date.UTC(2026, 11, 2, 12, 0, 0)
/** Handlers typed by the contract: a status or a body the contract does not allow is a type error. */
export const identityApi = createOpenApiHttp<paths>({ baseUrl: IDENTITY_API_BASE_URL })
/** The smallest Problem Details body of the contract; `const` keeps the code literal, so typed handlers accept it. */
export const identityProblem = <const Code extends string>(status: number, code: Code) => ({ type: 'about:blank', title: code, status, code })

export const identityApiServer = setupServer()
/** English unless a test says otherwise, as the app starts without a stored choice. */
export const testConnection: IdentityConnection = {
    apiBaseUrl: IDENTITY_API_BASE_URL,
    timeoutMs: 1_000,
    now: () => ANSWER_RECEIVED_AT,
    currentLanguage: () => 'en'
}

/**
 * Starts the fake server for the whole file and clears its handlers after each test.
 * A request with no handler fails the test: the adapter called a route the test did not expect.
 */
export function useIdentityApiServer() {
    beforeAll(() => identityApiServer.listen({ onUnhandledFrame: 'error' }))
    afterEach(() => identityApiServer.resetHandlers())
    afterAll(() => identityApiServer.close())
}
