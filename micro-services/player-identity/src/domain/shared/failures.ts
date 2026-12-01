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

/** One failure, or only some of them: `Failure<'invalidCredentials' | 'tooManyAttempts'>`. */
export type Failure<Name extends FailureName = FailureName> = (typeof failures)[Name]
