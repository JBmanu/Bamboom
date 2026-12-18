import type { AuthService } from '../services/authService.ts'
import { createHttpGoogleProfileMethods } from './httpGoogleProfileMethods.ts'
import { createHttpPasswordResetMethods } from './httpPasswordResetMethods.ts'
import { createHttpSessionMethods } from './httpSessionMethods.ts'
import type { IdentityConnection } from './sendIdentityRequest.ts'

/** Same origin as the app: nginx forwards `/api` to the gateway, so the session cookie travels without CORS. */
const DEFAULT_API_BASE_URL = '/api/identity'
const DEFAULT_TIMEOUT_MS = 10_000
/** `createTranslations` writes the chosen language there at start and at every change: no store to import from here. */
const readDocumentLanguage = () => document.documentElement.lang

/**
 * The AuthService that talks to the player-identity service through its HTTP contract.
 * Every option has a default for the app; tests pass an absolute address, a clock that does not move and a fixed language.
 */
export function createHttpAuthService({
    apiBaseUrl = DEFAULT_API_BASE_URL,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    now = Date.now,
    currentLanguage = readDocumentLanguage
}: Partial<IdentityConnection> = {}): AuthService {
    const connection: IdentityConnection = { apiBaseUrl, timeoutMs, now, currentLanguage }
    return {
        ...createHttpSessionMethods(connection),
        ...createHttpPasswordResetMethods(connection),
        ...createHttpGoogleProfileMethods(connection)
    }
}
