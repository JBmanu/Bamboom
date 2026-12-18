import { codesNamed } from '../caseConversion.ts'

/** The expected failures of the domain. Each code is the one of the HTTP contract, written once, as the name that holds it. */
export const failures = codesNamed(
    'invalidCredentials',
    'emailAlreadyRegistered',
    'usernameAlreadyTaken',
    'passwordTooCommon',
    'resetCodeInvalid',
    'resetCodeExpired',
    'resetNotConfirmed',
    'resetProofExpired',
    'googleSignInCancelled',
    'tooManyAttempts',
)

export type FailureName = keyof typeof failures

/** One failure, or only some of them: `Failure<'invalidCredentials' | 'tooManyAttempts'>`. */
export type Failure<Name extends FailureName = FailureName> = (typeof failures)[Name]

/** Failures the service handles itself: never answered as they are, so never in the contract. */
export const internalFailures = codesNamed('malformedResetCode', 'malformedResetToken', 'malformedSessionToken', 'noPendingGoogleProfile')

export type InternalFailureName = keyof typeof internalFailures

/** One internal failure, or only some of them. */
export type InternalFailure<Name extends InternalFailureName = InternalFailureName> = (typeof internalFailures)[Name]
