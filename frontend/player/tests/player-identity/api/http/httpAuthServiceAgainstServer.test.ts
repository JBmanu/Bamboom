import { isDeepStrictEqual } from 'node:util'
import { afterEach, beforeEach, vi } from 'vitest'
import { createHttpAuthService } from '../../../../src/player-identity/api/http/httpAuthService.ts'
import { ADA, RESET_CODE } from '../../../utils/testAccounts.ts'
import { type ContractFixtures, describeAuthServiceContract } from '../authServiceContract.ts'

type StoredCookie = Readonly<{ value: string; path: string }>

/** `Path=/api/identity/password-reset`: the cookie goes only to that path and below it, as a browser sends it. */
const isUnderPath = (requestPath: string, cookiePath: string) =>
    requestPath === cookiePath || requestPath.startsWith(cookiePath.endsWith('/') ? cookiePath : `${cookiePath}/`)

/** `Max-Age=0`, or an `Expires` in the past as `clearCookie` of Express writes it: the server asks to forget the cookie. */
function isRemoval(attributes: ReadonlyMap<string, string>) {
    const maxAge = attributes.get('max-age')
    const expires = attributes.get('expires')
    return (maxAge !== undefined && Number(maxAge) <= 0) || (expires !== undefined && Date.parse(expires) <= Date.now())
}

/**
 * The cookies of one browser, for the contract suite over HTTP in Node: name, value and `Path` only. A real jar would
 * refuse the `Secure` cookies of an `http://` server; the rules of the browser (`Secure`, `SameSite`, prefixes) are the
 * job of the e2e tests on the stack.
 */
function createMinimalCookieJar(sendRequest: typeof fetch = fetch) {
    const cookies = new Map<string, StoredCookie>()

    function keep(setCookieLine: string) {
        const [nameAndValue = '', ...attributeParts] = setCookieLine.split(';').map((part) => part.trim())
        const separator = nameAndValue.indexOf('=')
        const name = nameAndValue.slice(0, separator)
        const attributes = new Map(
            attributeParts.map((part) => {
                const [attribute = '', ...valueParts] = part.split('=')
                return [attribute.toLowerCase(), valueParts.join('=')] as const
            })
        )
        if (isRemoval(attributes)) cookies.delete(name)
        else cookies.set(name, { value: nameAndValue.slice(separator + 1), path: attributes.get('path') || '/' })
    }

    const fetchWithCookies: typeof fetch = async (input, init) => {
        const requestPath = new URL(input instanceof Request ? input.url : String(input)).pathname
        const cookieHeader = [...cookies]
            .filter(([, cookie]) => isUnderPath(requestPath, cookie.path))
            .map(([name, cookie]) => `${name}=${cookie.value}`)
            .join('; ')
        const headers = new Headers(init?.headers)
        if (cookieHeader !== '') headers.set('Cookie', cookieHeader)
        const response = await sendRequest(input, { ...init, headers })
        response.headers.getSetCookie().forEach(keep)
        return response
    }

    return { fetchWithCookies, cookieNames: () => [...cookies.keys()] }
}

/** `npm run contract-server` in player-identity; `npm run test:identity-contract` at the root starts it with this suite. */
const CONTRACT_SERVER_URL = process.env.IDENTITY_CONTRACT_SERVER_URL ?? 'http://127.0.0.1:3200'
/** What the suite hands to every adapter: the server starts each case from the same account and code. */
const SERVER_FIXTURES: ContractFixtures = { account: ADA, resetCode: RESET_CODE, googleEmail: '' }
/** Kept before the stub: the fixtures are not sent by the browser of the case. */
const sendRequest = globalThis.fetch

beforeEach(async () => {
    const answer = await sendRequest(`${CONTRACT_SERVER_URL}/contract-fixtures`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: SERVER_FIXTURES.account, resetCode: SERVER_FIXTURES.resetCode })
    })
    if (answer.status !== 204) throw new Error(`the contract server refused the fixtures: ${answer.status} ${await answer.text()}`)
    // A new browser for every case: no cookie is left from the case before.
    vi.stubGlobal('fetch', createMinimalCookieJar(sendRequest).fetchWithCookies)
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describeAuthServiceContract('http adapter against the identity service', (fixtures) => {
    const { account, resetCode } = fixtures
    if (!isDeepStrictEqual({ account, resetCode }, { account: SERVER_FIXTURES.account, resetCode: SERVER_FIXTURES.resetCode })) {
        throw new Error('the suite asked for fixtures the contract server did not prepare')
    }
    return createHttpAuthService({ apiBaseUrl: `${CONTRACT_SERVER_URL}/api/identity`, currentLanguage: () => 'en' })
})
