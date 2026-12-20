import type { AccountId } from '../account/account.ts'
import type { EmailAddress } from '../account/emailAddress.ts'
import { type AttemptWindow, checkAttemptAllowed, REQUEST_RESET_CODE_BY_EMAIL, type TooManyAttempts } from '../attempt-limits/attemptWindow.ts'
import { type Failure, failures } from '../shared/errors/failures.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { addDuration, durationOfMinutes, durationOfSeconds, type Instant, instantAt } from '../shared/time.ts'
import type { ResetCodeHash } from './resetCode.ts'
import type { ResetTokenHash } from './resetToken.ts'

/** How long a code may be confirmed after it is sent. */
export const RESET_CODE_LIFETIME = durationOfMinutes(10)
/** How long the same email waits before it may ask for another code. */
export const RESEND_WAIT = durationOfSeconds(60)
/** Wrong codes allowed: the next one is refused until the code expires, so a new code is needed. */
export const WRONG_CODES_ALLOWED = 5
/** How long a confirmed code lets the person choose a new password. */
export const RESET_PROOF_LIFETIME = durationOfMinutes(10)
/** Longer than the code and the proof: an expired code is still found, so it is told as expired, not as wrong (D6). */
export const PASSWORD_RESET_KEPT_FOR = durationOfMinutes(30)

/** What every phase knows: whose reset it is, the hash of the secret in its cookie, and until when it is kept. */
type ResetInProgress = Readonly<{
    email: EmailAddress
    tokenHash: ResetTokenHash
    requestedAt: Instant
    keptUntil: Instant
}>

/** The phases of a reset, in the order they come; their values are stored as they are. */
export const passwordResetPhases = { requested: 'requested', confirmed: 'confirmed' } as const

/** A code was sent, or for an unknown email pretended to be sent: it waits to be confirmed. */
export type RequestedPasswordReset = ResetInProgress &
    Readonly<{
        phase: typeof passwordResetPhases.requested
        accountId: AccountId | undefined
        codeHash: ResetCodeHash
        codeExpiresAt: Instant
        wrongCodeCount: number
    }>

/** The code was right: for a short time the person may choose a new password. Only a real account gets here. */
export type ConfirmedPasswordReset = ResetInProgress &
    Readonly<{
        phase: typeof passwordResetPhases.confirmed
        accountId: AccountId
        proofExpiresAt: Instant
    }>

/** A reset in progress: one of its phases, never something in between. `phase` tells them apart. */
export type PasswordReset = RequestedPasswordReset | ConfirmedPasswordReset

/** What starting a reset needs. `accountId` is undefined for an email nobody uses: the reset exists all the same (D8). */
export type PasswordResetStart = Readonly<{
    email: EmailAddress
    accountId: AccountId | undefined
    tokenHash: ResetTokenHash
    codeHash: ResetCodeHash
    now: Instant
}>

/** What a new code request is checked against: the last reset of the email and its requests of the last hour. */
export type CodeRequest = Readonly<{
    previousReset: PasswordReset | undefined
    requestWindow: AttemptWindow | undefined
    now: Instant
}>

/** A code to check: whether it matches is decided outside, by the code signer, in constant time. */
export type CodeConfirmation = Readonly<{ reset: PasswordReset; codeMatches: boolean; now: Instant }>

export type ResetCodeRefusal = Failure<'resetCodeExpired' | 'resetCodeInvalid'> | TooManyAttempts

/** Where checking a code can lead. */
export const resetCodeOutcomes = { confirmed: 'confirmed', wrongCode: 'wrong-code', refused: 'refused' } as const

/** Where checking a code leads. A wrong code changes the reset (one more wrong code), so it carries the reset to save. */
export type ResetCodeCheck =
    | Readonly<{ outcome: typeof resetCodeOutcomes.confirmed; reset: ConfirmedPasswordReset }>
    | Readonly<{ outcome: typeof resetCodeOutcomes.wrongCode; reset: RequestedPasswordReset }>
    | Readonly<{ outcome: typeof resetCodeOutcomes.refused; failure: ResetCodeRefusal }>

export type NewPasswordRefusal = Failure<'resetNotConfirmed' | 'resetProofExpired'>

/** The first phase: the code lasts a few minutes, the reset is kept longer. */
export function startPasswordReset({ email, accountId, tokenHash, codeHash, now }: PasswordResetStart): RequestedPasswordReset {
    return {
        phase: passwordResetPhases.requested,
        email,
        accountId,
        tokenHash,
        codeHash,
        requestedAt: now,
        codeExpiresAt: addDuration(now, RESET_CODE_LIFETIME),
        wrongCodeCount: 0,
        keptUntil: addDuration(now, PASSWORD_RESET_KEPT_FOR),
    }
}

/** Five wrong codes block the reset until its code expires: one rule, for checking a code and for asking a new one. */
function isBlockedByWrongCodes(reset: RequestedPasswordReset): boolean {
    return reset.wrongCodeCount >= WRONG_CODES_ALLOWED
}

/** After the resend wait, or when the code expires if wrong codes blocked it: a code lasts longer than the wait. */
export function nextCodeRequestAllowedAt(previousReset: PasswordReset): Instant {
    if (previousReset.phase === passwordResetPhases.requested && isBlockedByWrongCodes(previousReset)) return previousReset.codeExpiresAt
    return addDuration(previousReset.requestedAt, RESEND_WAIT)
}

/** A new code waits for the latest of: the resend wait, a block by wrong codes, the requests of the hour. */
export function checkCodeRequestAllowed({ previousReset, requestWindow, now }: CodeRequest): Result<void, TooManyAttempts> {
    const hourlyRequests = checkAttemptAllowed(requestWindow, now, REQUEST_RESET_CODE_BY_EMAIL)
    const possibleWaits = [hourlyRequests.ok ? undefined : hourlyRequests.failure.retryAllowedAt, previousReset === undefined ? undefined : nextCodeRequestAllowedAt(previousReset)]
    const waitsUntil = possibleWaits.flatMap((instant) => (instant !== undefined && now < instant ? [instant] : []))
    if (waitsUntil.length === 0) return succeed(undefined)
    return fail({ ...failures.tooManyAttempts, retryAllowedAt: instantAt(Math.max(...waitsUntil)) })
}

/** Expired comes before blocked (D6); a wrong code and an email nobody uses look the same (D8); a code works once. */
export function checkResetCode({ reset, codeMatches, now }: CodeConfirmation): ResetCodeCheck {
    if (reset.phase === passwordResetPhases.confirmed) return { outcome: resetCodeOutcomes.refused, failure: failures.resetCodeInvalid }
    if (now >= reset.codeExpiresAt) return { outcome: resetCodeOutcomes.refused, failure: failures.resetCodeExpired }
    if (isBlockedByWrongCodes(reset)) {
        return { outcome: resetCodeOutcomes.refused, failure: { ...failures.tooManyAttempts, retryAllowedAt: reset.codeExpiresAt } }
    }
    if (!codeMatches || reset.accountId === undefined) {
        return { outcome: resetCodeOutcomes.wrongCode, reset: { ...reset, wrongCodeCount: reset.wrongCodeCount + 1 } }
    }

    const { email, accountId, tokenHash, requestedAt } = reset
    return {
        outcome: resetCodeOutcomes.confirmed,
        reset: {
            phase: passwordResetPhases.confirmed,
            email,
            accountId,
            tokenHash,
            requestedAt,
            proofExpiresAt: addDuration(now, RESET_PROOF_LIFETIME),
            keptUntil: addDuration(now, PASSWORD_RESET_KEPT_FOR),
        },
    }
}

/** No reset at all is an expired proof: the browser drops the cookie when it is over. */
export function checkNewPasswordAllowed(reset: PasswordReset | undefined, now: Instant): Result<ConfirmedPasswordReset, NewPasswordRefusal> {
    if (reset === undefined) return fail(failures.resetProofExpired)
    if (reset.phase === passwordResetPhases.requested) return fail(failures.resetNotConfirmed)
    if (now >= reset.proofExpiresAt) return fail(failures.resetProofExpired)
    return succeed(reset)
}
