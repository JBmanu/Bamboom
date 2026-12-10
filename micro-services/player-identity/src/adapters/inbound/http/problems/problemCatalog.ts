import type { components } from '../contract/identityApiContract.ts'

type ErrorCode = components['schemas']['ErrorCode']

/** Every code the service answers with a Problem. `google-sign-in-cancelled` only travels in the redirect back from Google. */
export type ProblemCode = Exclude<ErrorCode, 'google-sign-in-cancelled'>

/** The one status of each code, as the contract declares it, and a fixed title that names the kind of problem. */
export const problemCatalog = {
    'invalid-credentials': { status: 401, title: 'Invalid credentials' },
    'email-already-registered': { status: 409, title: 'Email already registered' },
    'username-already-taken': { status: 409, title: 'Username already taken' },
    'password-too-common': { status: 422, title: 'Password too common' },
    'reset-code-invalid': { status: 422, title: 'Reset code invalid' },
    'reset-code-expired': { status: 410, title: 'Reset code expired' },
    'reset-not-confirmed': { status: 409, title: 'Reset not confirmed' },
    'reset-proof-expired': { status: 410, title: 'Reset proof expired' },
    'too-many-attempts': { status: 429, title: 'Too many attempts' },
    'session-expired': { status: 401, title: 'Session expired' },
    'invalid-input': { status: 400, title: 'Invalid input' },
    'malformed-request': { status: 400, title: 'Malformed request' },
    'cross-site-request': { status: 403, title: 'Cross-site request' },
    'request-too-large': { status: 413, title: 'Request too large' },
    'unsupported-media-type': { status: 415, title: 'Unsupported media type' },
    'server-failure': { status: 500, title: 'Server failure' },
} as const satisfies Record<ProblemCode, { status: number; title: string }>
