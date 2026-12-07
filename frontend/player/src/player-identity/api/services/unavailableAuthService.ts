import { failures } from '../../errors/failures.ts'
import { fail } from '../../errors/result.ts'
import type { AuthService } from './authService.ts'

/**
 * An AuthService that can never answer: every call ends with `serverFailure`.
 * It is the safety net for a wiring mistake (the app did not provide a service), never an adapter to choose on purpose:
 * the screens show their error banner instead of breaking.
 */
export function createUnavailableAuthService(): AuthService {
    const answerServerFailure = () => Promise.resolve(fail(failures.serverFailure))

    return {
        fetchCurrentPlayer: answerServerFailure,
        logIn: answerServerFailure,
        register: answerServerFailure,
        logOut: answerServerFailure,
        requestResetCode: answerServerFailure,
        confirmResetCode: answerServerFailure,
        setNewPassword: answerServerFailure,
        completeGoogleProfile: answerServerFailure,
        continueWithGoogle: answerServerFailure,
        fetchPendingGoogleProfile: answerServerFailure,
        cancelGoogleProfile: answerServerFailure
    }
}
