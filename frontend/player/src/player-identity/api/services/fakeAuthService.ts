import { failures, tooManyAttemptsUntil } from '../../errors/failures.ts'
import { fail, type Result, succeed } from '../../errors/result.ts'
import { type AuthService, type ConnectionFailure, type GoogleSignInOutcome, googleSignInStatuses, type Player } from './authService.ts'

const COMMON_PASSWORDS = new Set(['password', '12345678', '123456789', 'qwerty123', 'password1', 'iloveyou'])

type FakeAccount = {
    readonly username: string
    readonly email: string
    /** Absent for an account created through Google: it can only sign in through Google. */
    password?: string
}

export type FakeAuthServiceOptions = {
    accounts?: readonly FakeAccount[]
    /** The code the fake "sends" by email. */
    resetCode?: string
    resetCodeLifetimeMs?: number
    /** How long after the code is confirmed the new password can still be set. */
    resetProofLifetimeMs?: number
    /** How long the same email must wait before it can ask for another code. */
    resetCodeResendWaitMs?: number
    /** Wrong codes allowed before the pending reset is blocked. */
    maxWrongResetCodes?: number
    /** Time every answer takes, to see the loading states of the screens. */
    latencyMs?: number
    /** Failed log-ins allowed for one email before its log-in is blocked. */
    maxFailedLogIns?: number
    /** How long the log-in of an email stays blocked once the limit is reached. */
    logInLockoutMs?: number
    /** The email Google hands back on every trip to Google. */
    googleEmail?: string
}

/** The port, plus the two things only a test double can do. */
export type FakeAuthService = AuthService & {
    /** The next call, whichever it is, ends with this failure; the one after it works again. */
    failNextCall(failure: ConnectionFailure): void
    /** The next trip to Google ends as if the person closed the Google window; the one after it works again. */
    closeNextGoogleWindow(): void
}

/** What the server remembers about the codes of one email: it outlives the pending reset, which another email can replace. */
type ResetAttempts = { readonly requestedAt: number; wrongCodes: number }
/** `email` is the one that was typed, in lower case, whether or not an account has it. `confirmedAt` is set once the code is accepted. */
type PendingReset = { readonly email: string; readonly attempts: ResetAttempts; confirmedAt?: number }
type LogInAttempts = { failedLogIns: number; lockedUntil: number }

/** An in-memory AuthService: it behaves like the real backend will, so the screens can be built and tested before it exists. */
export function createFakeAuthService({
    accounts = [],
    latencyMs = 0,
    resetCode = '123456',
    maxWrongResetCodes = 5,
    resetCodeLifetimeMs = 10 * 60 * 1000,
    resetProofLifetimeMs = 10 * 60 * 1000,
    resetCodeResendWaitMs = 60 * 1000,
    maxFailedLogIns = 5,
    logInLockoutMs = 15 * 60 * 1000,
    googleEmail = 'player.google@example.com'
}: FakeAuthServiceOptions = {}): FakeAuthService {
    const knownAccounts: FakeAccount[] = accounts.map((account) => ({ ...account }))
    const logInAttemptsByEmail = new Map<string, LogInAttempts>()
    const resetAttemptsByEmail = new Map<string, ResetAttempts>()

    let signedInPlayer: Player | undefined
    let pendingReset: PendingReset | undefined
    let pendingGoogleEmail: string | undefined
    let nextCallFailure: ConnectionFailure | undefined
    let isNextGoogleWindowClosing = false

    const toComparable = (text: string) => text.toLowerCase()
    const isSameText = (first: string, second: string) => toComparable(first) === toComparable(second)
    const findAccountByEmail = (email: string) => knownAccounts.find((account) => isSameText(account.email, email))
    const isUsernameTaken = (username: string) => knownAccounts.some((account) => isSameText(account.username, username))
    const toPlayer = ({ username, email }: FakeAccount): Player => ({ username, email })
    const logInLockedUntil = (email: string) => logInAttemptsByEmail.get(toComparable(email))?.lockedUntil ?? 0
    const resetCodeExpiresAt = ({ requestedAt }: ResetAttempts) => requestedAt + resetCodeLifetimeMs
    /** Wrong codes block the code, not the request of a new one: like the server, only the resend wait counts. */
    const nextCodeRequestAllowedAt = ({ requestedAt }: ResetAttempts) => requestedAt + resetCodeResendWaitMs
    const isCommonPassword = (password: string) => COMMON_PASSWORDS.has(toComparable(password))

    function recordFailedLogIn(email: string) {
        const comparableEmail = toComparable(email)
        const attempts = logInAttemptsByEmail.get(comparableEmail) ?? { failedLogIns: 0, lockedUntil: 0 }
        attempts.failedLogIns += 1
        if (attempts.failedLogIns >= maxFailedLogIns) {
            attempts.failedLogIns = 0 // once the lockout is over, the count starts again
            attempts.lockedUntil = Date.now() + logInLockoutMs
        }
        logInAttemptsByEmail.set(comparableEmail, attempts)
    }

    async function answer<Value, Reason>(produceAnswer: () => Result<Value, NoInfer<Reason>>): Promise<Result<Value, Reason | ConnectionFailure>> {
        if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs))
        if (nextCallFailure) {
            const failure = nextCallFailure
            nextCallFailure = undefined
            return fail(failure)
        }
        return produceAnswer()
    }

    return {
        failNextCall(failure) {
            nextCallFailure = failure
        },

        fetchCurrentPlayer: () => answer(() => succeed(signedInPlayer)),

        logIn: ({ email, password }) =>
            answer(() => {
                const lockedUntil = logInLockedUntil(email)
                if (Date.now() < lockedUntil) return fail(tooManyAttemptsUntil(lockedUntil))
                const account = findAccountByEmail(email)
                if (!account || account.password === undefined || account.password !== password) {
                    recordFailedLogIn(email) // unknown emails count too, or the lockout would tell which emails exist
                    return fail(failures.invalidCredentials)
                }
                logInAttemptsByEmail.delete(toComparable(email))
                signedInPlayer = toPlayer(account)
                return succeed(signedInPlayer)
            }),

        register: ({ username, email, password }) =>
            answer(() => {
                if (findAccountByEmail(email)) return fail(failures.emailAlreadyRegistered)
                if (isUsernameTaken(username)) return fail(failures.usernameAlreadyTaken)
                if (isCommonPassword(password)) return fail(failures.passwordTooCommon)
                const newAccount = { username, email: toComparable(email), password }
                knownAccounts.push(newAccount)
                signedInPlayer = toPlayer(newAccount)
                return succeed(signedInPlayer)
            }),

        logOut: () =>
            answer(() => {
                signedInPlayer = undefined
                return succeed(undefined)
            }),

        requestResetCode: ({ email }) =>
            answer(() => {
                const typedEmail = toComparable(email)
                const previousAttempts = resetAttemptsByEmail.get(typedEmail)
                const retryAllowedAt = previousAttempts ? nextCodeRequestAllowedAt(previousAttempts) : 0
                if (Date.now() < retryAllowedAt) return fail(tooManyAttemptsUntil(retryAllowedAt))

                const attempts = { requestedAt: Date.now(), wrongCodes: 0 }
                resetAttemptsByEmail.set(typedEmail, attempts)
                pendingReset = { email: typedEmail, attempts }
                return succeed({ resendAllowedAt: attempts.requestedAt + resetCodeResendWaitMs })
            }),

        confirmResetCode: ({ code }) =>
            answer(() => {
                if (!pendingReset) return fail(failures.resetCodeInvalid)
                const { attempts } = pendingReset
                if (Date.now() >= resetCodeExpiresAt(attempts)) return fail(failures.resetCodeExpired)
                if (attempts.wrongCodes >= maxWrongResetCodes) return fail(tooManyAttemptsUntil(resetCodeExpiresAt(attempts)))
                if (findAccountByEmail(pendingReset.email) === undefined || code !== resetCode) {
                    attempts.wrongCodes += 1
                    return fail(failures.resetCodeInvalid)
                }
                pendingReset.confirmedAt = Date.now()
                return succeed(undefined)
            }),

        setNewPassword: ({ password }) =>
            answer(() => {
                if (pendingReset === undefined) return fail(failures.resetProofExpired)
                if (pendingReset.confirmedAt === undefined) return fail(failures.resetNotConfirmed)
                if (Date.now() - pendingReset.confirmedAt > resetProofLifetimeMs) return fail(failures.resetProofExpired)
                if (isCommonPassword(password)) return fail(failures.passwordTooCommon)
                const account = findAccountByEmail(pendingReset.email)
                if (!account) return fail(failures.resetNotConfirmed)
                account.password = password
                pendingReset = undefined
                return succeed(undefined)
            }),

        closeNextGoogleWindow() {
            isNextGoogleWindowClosing = true
        },

        cancelGoogleProfile: () =>
            answer(() => {
                pendingGoogleEmail = undefined
                return succeed(undefined)
            }),

        continueWithGoogle: () =>
            answer(() => {
                if (isNextGoogleWindowClosing) {
                    isNextGoogleWindowClosing = false
                    return fail(failures.googleSignInCancelled)
                }
                const knownAccount = findAccountByEmail(googleEmail)
                if (knownAccount) {
                    signedInPlayer = toPlayer(knownAccount)
                    return succeed<GoogleSignInOutcome>({
                        status: googleSignInStatuses.signedIn,
                        player: signedInPlayer
                    })
                }
                pendingGoogleEmail = googleEmail
                return succeed<GoogleSignInOutcome>({ status: googleSignInStatuses.profileToComplete })
            }),

        fetchPendingGoogleProfile: () => answer(() => succeed(pendingGoogleEmail === undefined ? undefined : { email: pendingGoogleEmail })),

        completeGoogleProfile: ({ username }) =>
            answer(() => {
                if (pendingGoogleEmail === undefined) return fail(failures.sessionExpired)
                if (isUsernameTaken(username)) return fail(failures.usernameAlreadyTaken)
                const newAccount = { username, email: toComparable(pendingGoogleEmail) }
                knownAccounts.push(newAccount)
                signedInPlayer = toPlayer(newAccount)
                pendingGoogleEmail = undefined
                return succeed(signedInPlayer)
            })
    }
}
