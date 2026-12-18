/** The expected failures of the domain. Each code is the one of the HTTP contract, written once and compared by value. */
export const failures = {
    invalidCredentials: { code: 'invalid-credentials' },
    emailAlreadyRegistered: { code: 'email-already-registered' },
    usernameAlreadyTaken: { code: 'username-already-taken' },
    passwordTooCommon: { code: 'password-too-common' },
    resetCodeInvalid: { code: 'reset-code-invalid' },
    resetCodeExpired: { code: 'reset-code-expired' },
    resetNotConfirmed: { code: 'reset-not-confirmed' },
    resetProofExpired: { code: 'reset-proof-expired' },
    googleSignInCancelled: { code: 'google-sign-in-cancelled' },
    tooManyAttempts: { code: 'too-many-attempts' },
} as const satisfies Record<string, { code: string }>
export type FailureName = keyof typeof failures
export type Failure<Name extends FailureName = FailureName> = (typeof failures)[Name]

/** Failures the service handles itself: never answered, so never in the contract. */
export const internalFailures = {
    malformedResetCode: { code: 'malformed-reset-code' },
    malformedResetToken: { code: 'malformed-reset-token' },
} as const satisfies Record<string, { code: string }>
export type InternalFailureName = keyof typeof internalFailures
export type InternalFailure<Name extends InternalFailureName = InternalFailureName> = (typeof internalFailures)[Name]
