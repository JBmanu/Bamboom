import { beforeEach, describe, expect, it } from 'vitest'
import { type AuthService, googleSignInStatuses } from '../../../src/player-identity/api/services/authService.ts'
import { failures } from '../../../src/player-identity/errors/failures.ts'
import { fail, succeed } from '../../../src/player-identity/errors/result.ts'
import {
    ADA,
    ADA_CREDENTIALS,
    ADA_FROM_GOOGLE,
    ADA_PLAYER,
    ADA_WRONG_PASSWORD_CREDENTIALS,
    COMMON_PASSWORD,
    GRACE,
    GRACE_CREDENTIALS,
    GRACE_PLAYER,
    NEW_PASSWORD,
    OTHER_NEW_PASSWORD,
    RESET_CODE,
    UNKNOWN_EMAIL,
    WRONG_PASSWORD,
    WRONG_RESET_CODE
} from '../../utils/testAccounts.ts'

/** Any code sent: the moment another one may be asked for depends on the adapter and on its clock. */
const codeSent = succeed({ resendAllowedAt: expect.any(Number) })

const tooManyAttemptsRefusal = fail({ ...failures.tooManyAttempts, retryAllowedAt: expect.any(Number) })

export type ContractFixtures = {
    /** An account that exists before the test starts. */
    readonly account: { readonly username: string; readonly email: string; readonly password: string }
    /** The code the adapter sends for a password reset. */
    readonly resetCode: string
    /** The email Google hands back when the adapter takes the person to Google. */
    readonly googleEmail: string
}

/**
 * Every method of the port. `satisfies` makes a new method break the build
 * until it is listed here, so adapter and decorator tests never miss it.
 */
export const portMethodNames = Object.keys({
    fetchCurrentPlayer: true,
    logIn: true,
    register: true,
    logOut: true,
    requestResetCode: true,
    confirmResetCode: true,
    setNewPassword: true,
    completeGoogleProfile: true,
    continueWithGoogle: true,
    fetchPendingGoogleProfile: true,
    cancelGoogleProfile: true
} satisfies Record<keyof AuthService, true>) as (keyof AuthService)[]

/** More wrong codes than any sensible limit allows: after this many, the reset must be blocked. */
const MOST_FAILED_LOG_INS_TO_TRY = 25
const MOST_WRONG_CODES_TO_TRY = 25

/**
 * What every AuthService must do, whoever implements it: the fake adapter now, the HTTP adapter on the day of the backend.
 * The adapter is built with `createService`, which must give it the fixtures as the state it starts from.
 */
export function describeAuthServiceContract(adapterName: string, createService: (fixtures: ContractFixtures) => AuthService) {
    describe(`AuthService contract: ${adapterName}`, () => {
        let service: AuthService

        beforeEach(() => {
            service = createService({ account: { ...ADA }, resetCode: RESET_CODE, googleEmail: ADA_FROM_GOOGLE.email })
        })

        describe('session', () => {
            it('starts with nobody signed in', async () => {
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
            })

            it('signs in with the right credentials and remembers who is signed in', async () => {
                expect(await service.logIn(ADA_CREDENTIALS)).toEqual(succeed(ADA_PLAYER))
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(ADA_PLAYER))
            })

            it('refuses a wrong password and stays signed out', async () => {
                expect(
                    await service.logIn({
                        email: ADA.email,
                        password: WRONG_PASSWORD
                    })
                ).toEqual(fail(failures.invalidCredentials))
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
            })

            it('refuses an unknown email with the very same answer as a wrong password', async () => {
                const wrongPassword = await service.logIn({ email: ADA.email, password: WRONG_PASSWORD })
                const unknownEmail = await service.logIn({ email: UNKNOWN_EMAIL, password: ADA.password })

                expect(unknownEmail).toEqual(wrongPassword)
            })

            it('signs out, and signing out again is not a failure', async () => {
                await service.logIn(ADA_CREDENTIALS)

                expect(await service.logOut()).toEqual(succeed(undefined))
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
                expect(await service.logOut()).toEqual(succeed(undefined))
            })

            it('blocks the log-in after too many failed attempts, even with the right password', async () => {
                const answers = []
                for (let attempt = 0; attempt < MOST_FAILED_LOG_INS_TO_TRY; attempt++) {
                    answers.push(await service.logIn(ADA_WRONG_PASSWORD_CREDENTIALS))
                }

                expect(answers).toContainEqual(tooManyAttemptsRefusal)
                expect(await service.logIn(ADA_CREDENTIALS)).toEqual(tooManyAttemptsRefusal)
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
            })

            it('blocks an unknown email just like a registered one, so the block never tells which emails exist', async () => {
                const answers = []
                for (let attempt = 0; attempt < MOST_FAILED_LOG_INS_TO_TRY; attempt++) {
                    answers.push(await service.logIn({ email: UNKNOWN_EMAIL, password: WRONG_PASSWORD }))
                }

                expect(answers).toContainEqual(tooManyAttemptsRefusal)
            })
            it('signs in with the email written in other letter case, and answers with the registered one', async () => {
                const upperCaseCredentials = { email: ADA.email.toUpperCase(), password: ADA.password }
                expect(await service.logIn(upperCaseCredentials)).toEqual(succeed(ADA_PLAYER))
            })

            it('counts the failed attempts of an email whatever its letter case', async () => {
                const answers = []
                for (let attempt = 0; attempt < MOST_FAILED_LOG_INS_TO_TRY; attempt++) {
                    const credentials = {
                        email: attempt % 2 === 0 ? ADA_WRONG_PASSWORD_CREDENTIALS.email : ADA_WRONG_PASSWORD_CREDENTIALS.email.toUpperCase(),
                        password: ADA_WRONG_PASSWORD_CREDENTIALS.password
                    }
                    answers.push(await service.logIn(credentials))
                }

                expect(answers).toContainEqual(tooManyAttemptsRefusal)
                expect(await service.logIn(ADA_CREDENTIALS)).toEqual(tooManyAttemptsRefusal)
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
            })
        })

        describe('the end of a block', () => {
            it.each([
                [
                    'a blocked log-in',
                    async () => {
                        for (let attempt = 0; attempt < MOST_FAILED_LOG_INS_TO_TRY; attempt++) await service.logIn(ADA_WRONG_PASSWORD_CREDENTIALS)
                        return service.logIn(ADA_CREDENTIALS)
                    }
                ],
                [
                    'a code asked again right away',
                    async () => {
                        await service.requestResetCode({ email: ADA.email })
                        return service.requestResetCode({ email: ADA.email })
                    }
                ],
                [
                    'a reset blocked by wrong codes',
                    async () => {
                        await service.requestResetCode({ email: ADA.email })
                        for (let attempt = 0; attempt < MOST_WRONG_CODES_TO_TRY; attempt++) await service.confirmResetCode({ code: WRONG_RESET_CODE })
                        return service.confirmResetCode({ code: RESET_CODE })
                    }
                ]
            ])('given %s, when the email tries again, then the refusal names a moment in the future', async (_situation, tryAgain) => {
                const triedAt = Date.now()

                expect(await tryAgain()).toEqual(
                    fail({
                        ...failures.tooManyAttempts,
                        retryAllowedAt: expect.toSatisfy((moment: number) => moment > triedAt)
                    })
                )
            })
        })

        describe('registration', () => {
            const newcomerWithCapitals = {
                username: GRACE.username.toUpperCase(),
                email: GRACE.email.toUpperCase(),
                password: GRACE.password
            }
            const newcomerWithCommonPassword = { ...GRACE, password: COMMON_PASSWORD }

            it('creates the account and signs the person in', async () => {
                expect(await service.register(GRACE)).toEqual(succeed(GRACE_PLAYER))
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(GRACE_PLAYER))
            })

            it('lets the new account sign in again later', async () => {
                await service.register(GRACE)
                await service.logOut()

                expect(await service.logIn(GRACE_CREDENTIALS)).toEqual(succeed(GRACE_PLAYER))
            })

            it('refuses an email that is already registered', async () => {
                expect(await service.register({ ...GRACE, email: ADA.email })).toEqual(fail(failures.emailAlreadyRegistered))
            })

            it('refuses a username that is already taken', async () => {
                expect(await service.register({ ...GRACE, username: ADA.username })).toEqual(fail(failures.usernameAlreadyTaken))
            })

            it('refuses an email that differs from a registered one only by letter case', async () => {
                expect(await service.register({ ...GRACE, email: ADA.email.toUpperCase() })).toEqual(fail(failures.emailAlreadyRegistered))
            })

            it('refuses a username that differs from a registered one only by letter case', async () => {
                expect(await service.register({ ...GRACE, username: ADA.username.toUpperCase() })).toEqual(fail(failures.usernameAlreadyTaken))
            })

            it('signs in with the email in lower case after registering it with capital letters', async () => {
                await service.register(newcomerWithCapitals)
                await service.logOut()
                expect(await service.logIn(GRACE_CREDENTIALS)).toEqual(succeed({ username: newcomerWithCapitals.username, email: GRACE.email }))
            })

            it('refuses a username that differs from one registered with capital letters only by letter case', async () => {
                await service.register(newcomerWithCapitals)
                expect(await service.register({ ...GRACE, email: UNKNOWN_EMAIL })).toEqual(fail(failures.usernameAlreadyTaken))
            })

            it('given a common password, when an account is registered, then it is refused and no account is created', async () => {
                expect(await service.register(newcomerWithCommonPassword)).toEqual(fail(failures.passwordTooCommon))
                expect(await service.fetchCurrentPlayer()).toEqual(succeed(undefined))
                expect(await service.logIn(newcomerWithCommonPassword)).toEqual(fail(failures.invalidCredentials))
            })

            it('given a common password written in other letter case, when an account is registered, then it is refused the same way', async () => {
                const newcomerWithUpperCaseCommonPassword = { ...GRACE, password: COMMON_PASSWORD.toUpperCase() }
                expect(await service.register(newcomerWithUpperCaseCommonPassword)).toEqual(fail(failures.passwordTooCommon))
            })
        })

        describe('password reset', () => {
            it('given a registered and an unknown email, when each asks for a code, then both are told a moment in the future to ask again', async () => {
                const askedAt = Date.now()
                const codeSentWithAFutureResend = succeed({ resendAllowedAt: expect.toSatisfy((moment: number) => moment > askedAt) })

                expect(await service.requestResetCode({ email: ADA.email })).toEqual(codeSentWithAFutureResend)
                expect(await service.requestResetCode({ email: UNKNOWN_EMAIL })).toEqual(codeSentWithAFutureResend)
            })

            it('accepts the code that was sent', async () => {
                await service.requestResetCode({ email: ADA.email })

                expect(await service.confirmResetCode({ code: RESET_CODE })).toEqual(succeed(undefined))
            })

            it('when the same email asks for a code again right away, the request is refused', async () => {
                await service.requestResetCode({ email: ADA.email })

                expect(await service.requestResetCode({ email: ADA.email })).toEqual(tooManyAttemptsRefusal)
            })

            it('when an unknown email asks again right away, the refusal is the same as for a registered one', async () => {
                await service.requestResetCode({ email: ADA.email })
                await service.requestResetCode({ email: UNKNOWN_EMAIL })

                const registered = await service.requestResetCode({ email: ADA.email })
                const unknown = await service.requestResetCode({ email: UNKNOWN_EMAIL })

                expect(unknown).toEqual(tooManyAttemptsRefusal)
                expect(registered).toEqual(tooManyAttemptsRefusal)
            })

            it('when a typo is corrected right away with another email, the request is accepted', async () => {
                await service.requestResetCode({ email: UNKNOWN_EMAIL })

                expect(await service.requestResetCode({ email: ADA.email })).toEqual(codeSent)
            })

            it('when a request is refused for coming too soon, the code already sent still works', async () => {
                await service.requestResetCode({ email: ADA.email })

                expect(await service.confirmResetCode({ code: RESET_CODE })).toEqual(succeed(undefined))
            })

            it('refuses a wrong code', async () => {
                await service.requestResetCode({ email: ADA.email })

                expect(await service.confirmResetCode({ code: WRONG_RESET_CODE })).toEqual(fail(failures.resetCodeInvalid))
            })

            it('refuses a code when no reset was requested', async () => {
                expect(await service.confirmResetCode({ code: RESET_CODE })).toEqual(fail(failures.resetCodeInvalid))
            })

            it('gives an unknown email the same refusal as a wrong code, never a hint', async () => {
                await service.requestResetCode({ email: UNKNOWN_EMAIL })

                expect(await service.confirmResetCode({ code: RESET_CODE })).toEqual(fail(failures.resetCodeInvalid))
            })

            it('blocks the reset after too many wrong codes, even for the right one', async () => {
                await service.requestResetCode({ email: ADA.email })
                const answers = []
                for (let attempt = 0; attempt < MOST_WRONG_CODES_TO_TRY; attempt++) {
                    answers.push(await service.confirmResetCode({ code: WRONG_RESET_CODE }))
                }

                expect(answers).toContainEqual(tooManyAttemptsRefusal)
                expect(await service.confirmResetCode({ code: RESET_CODE })).toEqual(tooManyAttemptsRefusal)
            })

            it('does not accept a new password before the code is confirmed', async () => {
                await service.requestResetCode({ email: ADA.email })

                expect(await service.setNewPassword({ password: NEW_PASSWORD })).toEqual(fail(failures.resetNotConfirmed))
            })

            it('changes the password once the code is confirmed: the new one works, the old one does not', async () => {
                await service.requestResetCode({ email: ADA.email })
                await service.confirmResetCode({ code: RESET_CODE })

                expect(await service.setNewPassword({ password: NEW_PASSWORD })).toEqual(succeed(undefined))
                expect(await service.logIn(ADA_CREDENTIALS)).toEqual(fail(failures.invalidCredentials))
                expect(await service.logIn({ email: ADA.email, password: NEW_PASSWORD })).toEqual(succeed(ADA_PLAYER))
            })

            it('lets a confirmed reset be used only once: after it, the time to choose a password is over', async () => {
                await service.requestResetCode({ email: ADA.email })
                await service.confirmResetCode({ code: RESET_CODE })
                await service.setNewPassword({ password: NEW_PASSWORD })

                expect(await service.setNewPassword({ password: OTHER_NEW_PASSWORD })).toEqual(fail(failures.resetProofExpired))
            })

            it('given a confirmed reset, when a common password is chosen, then it is refused and the reset can still be finished', async () => {
                await service.requestResetCode({ email: ADA.email })
                await service.confirmResetCode({ code: RESET_CODE })
                expect(await service.setNewPassword({ password: COMMON_PASSWORD })).toEqual(fail(failures.passwordTooCommon))
                expect(await service.setNewPassword({ password: NEW_PASSWORD })).toEqual(succeed(undefined))
                expect(await service.logIn({ email: ADA.email, password: NEW_PASSWORD })).toEqual(succeed(ADA_PLAYER))
            })
        })

        describe('Google profile, when nothing is pending', () => {
            it('when nothing is pending, completing the profile ends with a session expired', async () => {
                expect(await service.completeGoogleProfile({ username: ADA_FROM_GOOGLE.username })).toEqual(fail(failures.sessionExpired))
            })

            it('when nobody is waiting to complete a Google profile, asking for it answers nobody, not a failure', async () => {
                expect(await service.fetchPendingGoogleProfile()).toEqual(succeed(undefined))
            })

            it('when nothing is pending, cancelling is not a failure', async () => {
                expect(await service.cancelGoogleProfile()).toEqual(succeed(undefined))
            })
        })
    })
}

/**
 * The trip to Google and the profile it leaves pending: the fake does it now, the HTTP adapter from the day the server
 * signs in with Google (F26). Kept apart so that adapter can run the contract above without these cases.
 */
export function describeGoogleSignInContract(adapterName: string, createService: (fixtures: ContractFixtures) => AuthService) {
    describe(`AuthService contract, Google sign-in: ${adapterName}`, () => {
        let service: AuthService

        beforeEach(() => {
            service = createService({ account: { ...ADA }, resetCode: RESET_CODE, googleEmail: ADA_FROM_GOOGLE.email })
        })

        it('when Google brings an email with no account, the person has a profile to complete holding that email', async () => {
            expect(await service.continueWithGoogle()).toEqual(succeed({ status: googleSignInStatuses.profileToComplete }))
            expect(await service.fetchPendingGoogleProfile()).toEqual(succeed({ email: ADA_FROM_GOOGLE.email }))
        })

        it('when Google brings the email of an existing account, the person is signed in as that account', async () => {
            await service.register({
                username: ADA_FROM_GOOGLE.username,
                email: ADA_FROM_GOOGLE.email,
                password: ADA.password
            })
            await service.logOut()

            const knownPlayer = { username: ADA_FROM_GOOGLE.username, email: ADA_FROM_GOOGLE.email }
            expect(await service.continueWithGoogle()).toEqual(
                succeed({
                    status: googleSignInStatuses.signedIn,
                    player: knownPlayer
                })
            )
            expect(await service.fetchCurrentPlayer()).toEqual(succeed(knownPlayer))
        })

        it('when the person chooses a free nickname, they are signed in and nothing is left pending', async () => {
            await service.continueWithGoogle()
            const completed = await service.completeGoogleProfile({ username: ADA_FROM_GOOGLE.username })
            const googlePlayer = { username: ADA_FROM_GOOGLE.username, email: ADA_FROM_GOOGLE.email }

            expect(completed).toEqual(succeed(googlePlayer))
            expect(await service.fetchCurrentPlayer()).toEqual(succeed(googlePlayer))
            expect(await service.fetchPendingGoogleProfile()).toEqual(succeed(undefined))
        })

        it('when the nickname is taken, even with other letter case, the profile stays pending so another one can be tried', async () => {
            await service.continueWithGoogle()
            const refused = await service.completeGoogleProfile({ username: ADA.username.toUpperCase() })

            expect(refused).toEqual(fail(failures.usernameAlreadyTaken))
            expect(await service.fetchPendingGoogleProfile()).toEqual(succeed({ email: ADA_FROM_GOOGLE.email }))
            expect(await service.completeGoogleProfile({ username: ADA_FROM_GOOGLE.username })).toEqual(succeed(ADA_FROM_GOOGLE))
        })

        it('when the person cancels the pending profile, nothing is left pending and completing it is refused', async () => {
            await service.continueWithGoogle()

            expect(await service.fetchPendingGoogleProfile()).toEqual(succeed({ email: ADA_FROM_GOOGLE.email }))
            expect(await service.cancelGoogleProfile()).toEqual(succeed(undefined))
            expect(await service.fetchPendingGoogleProfile()).toEqual(succeed(undefined))
            expect(await service.completeGoogleProfile({ username: ADA_FROM_GOOGLE.username })).toEqual(fail(failures.sessionExpired))
        })

        it('when an account was created through Google, logging in with a password is refused', async () => {
            await service.continueWithGoogle()
            expect(await service.completeGoogleProfile({ username: ADA_FROM_GOOGLE.username })).toEqual(succeed(ADA_FROM_GOOGLE))

            await service.logOut()
            expect(await service.logIn(GRACE_CREDENTIALS)).toEqual(fail(failures.invalidCredentials))
        })
    })
}
