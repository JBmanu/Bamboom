import { readFileSync } from 'node:fs'
import { parse } from 'yaml'

/**
 * Values of the contract, written here once for every test of the service.
 * Never imported from `src`: a wrong path or name in the service must make the tests fail, not follow it.
 */
export const IDENTITY_API = '/api/identity'

export const IDENTITY_PATHS = {
    accounts: `${IDENTITY_API}/accounts`,
    session: `${IDENTITY_API}/session`,
    pendingGoogleProfile: `${IDENTITY_API}/google/pending-profile`,
    pendingGoogleProfileCompletion: `${IDENTITY_API}/google/pending-profile/completion`,
} as const

export const SESSION_COOKIE_NAME = '__Host-session'
export const PROBLEM_CONTENT_TYPE = 'application/problem+json; charset=utf-8'

export type ContractNode = Record<string, unknown>

/** The contract as a plain object, for the tests that compare the service with it. */
export const contractDocument = parse(readFileSync(new URL('../../contract/openapi.yaml', import.meta.url), 'utf8')) as ContractNode
