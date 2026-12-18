import type { AccountRepository } from '../../domain/account/accountRepository.ts'
import { changePassword } from '../../domain/account/changePassword.ts'
import type { EmailAddress } from '../../domain/account/emailAddress.ts'
import { checkPasswordAcceptable } from '../../domain/account/passwordPolicy.ts'
import { REQUEST_RESET_CODE_BY_EMAIL } from '../../domain/attempt-limits/attemptWindow.ts'
import type { AttemptWindowRepository } from '../../domain/attempt-limits/attemptWindowRepository.ts'
import {
    checkCodeRequestAllowed,
    checkNewPasswordAllowed,
    checkResetCode,
    nextCodeRequestAllowedAt,
    passwordResetPhases,
    resetCodeOutcomes,
    startPasswordReset,
} from '../../domain/password-reset/passwordReset.ts'
import type { PasswordResetRepository } from '../../domain/password-reset/passwordResetRepository.ts'
import type { ResetToken } from '../../domain/password-reset/resetToken.ts'
import { failures } from '../../domain/shared/errors/failures.ts'
import { fail, succeed } from '../../domain/shared/errors/result.ts'
import type { ConfirmResetCode, RequestResetCode, SetNewPassword } from '../ports/inbound/passwordResetUseCases.ts'
import type { DomainEventPublisher } from '../ports/outbound/domainEventPublisher.ts'
import type { Mailer } from '../ports/outbound/mailer.ts'
import type { Clock, PasswordHasher, ResetCodeSigner, ResetTokenHasher, SecretGenerator } from '../ports/outbound/technicalPorts.ts'
import { logInAttemptKeyOf } from './logIn.ts'

export type PasswordResetDependencies = Readonly<{
    accounts: AccountRepository
    passwordResets: PasswordResetRepository
    attemptWindows: AttemptWindowRepository
    clock: Clock
    secretGenerator: SecretGenerator
    resetTokenHasher: ResetTokenHasher
    resetCodeSigner: ResetCodeSigner
    passwordHasher: PasswordHasher
    mailer: Mailer
    eventPublisher: DomainEventPublisher
}>

/** The key of the code requests of one email, next to the failed log-ins of F21. */
export function requestResetCodeAttemptKeyOf(email: EmailAddress): string {
    return `request-reset-code-by-email:${email}`
}

/** The reset the cookie points to; a missing cookie points to none. */
async function findResetOfToken({ passwordResets, resetTokenHasher }: PasswordResetDependencies, resetToken: ResetToken | undefined) {
    return resetToken === undefined ? undefined : passwordResets.findPasswordResetByTokenHash(resetTokenHasher.hashResetToken(resetToken))
}

/**
 * An unknown email goes through the same steps (a reset without account, a code made and signed, the requests
 * counted), so neither the answer nor its time tells who has an account (D8). Only the mail is skipped, and it
 * leaves without being awaited.
 */
export function createRequestResetCode(dependencies: PasswordResetDependencies): RequestResetCode {
    const { accounts, passwordResets, attemptWindows, clock, secretGenerator, resetTokenHasher, resetCodeSigner, mailer } = dependencies
    return async ({ email, language }) => {
        const now = clock.now()
        const attemptKey = requestResetCodeAttemptKeyOf(email)
        const allowedRequest = checkCodeRequestAllowed({
            previousReset: await passwordResets.findPasswordResetByEmail(email),
            requestWindow: await attemptWindows.findAttemptWindow(attemptKey),
            now,
        })
        if (!allowedRequest.ok) return fail(allowedRequest.failure)

        await attemptWindows.countAttempt(attemptKey, now, REQUEST_RESET_CODE_BY_EMAIL)
        const account = await accounts.findAccountByEmail(email)
        const resetToken = secretGenerator.generateResetToken()
        const code = secretGenerator.generateResetCode()
        const reset = startPasswordReset({
            email,
            accountId: account?.id,
            tokenHash: resetTokenHasher.hashResetToken(resetToken),
            codeHash: resetCodeSigner.signResetCode(code),
            now,
        })
        await passwordResets.savePasswordReset(reset)
        if (account !== undefined) void mailer.sendResetCode({ to: email, code, language })

        return succeed({ resetToken, resendAllowedAt: nextCodeRequestAllowedAt(reset) })
    }
}

/** A wrong code is saved before answering: the count of wrong codes must survive the request. */
export function createConfirmResetCode(dependencies: PasswordResetDependencies): ConfirmResetCode {
    const { passwordResets, clock, resetCodeSigner } = dependencies
    return async ({ resetToken, code }) => {
        const reset = await findResetOfToken(dependencies, resetToken)
        if (reset === undefined) return fail(failures.resetCodeInvalid)

        const codeMatches = reset.phase === passwordResetPhases.requested && resetCodeSigner.resetCodeMatches(code, reset.codeHash)
        const check = checkResetCode({ reset, codeMatches, now: clock.now() })
        if (check.outcome === resetCodeOutcomes.refused) return fail(check.failure)

        await passwordResets.savePasswordReset(check.reset)
        return check.outcome === resetCodeOutcomes.confirmed ? succeed(undefined) : fail(failures.resetCodeInvalid)
    }
}

/**
 * The account is saved first, then the sessions end through the event, then the reset is forgotten: if ending the
 * sessions fails, the reset is still there and the person can try again (decision H). Who chose a new password has
 * proved the email is theirs, so the failed log-ins of that email are forgotten too (decision K).
 */
export function createSetNewPassword(dependencies: PasswordResetDependencies): SetNewPassword {
    const { accounts, passwordResets, attemptWindows, clock, passwordHasher, eventPublisher } = dependencies
    return async ({ resetToken, password }) => {
        const now = clock.now()
        const allowedChoice = checkNewPasswordAllowed(await findResetOfToken(dependencies, resetToken), now)
        if (!allowedChoice.ok) return fail(allowedChoice.failure)

        const confirmedReset = allowedChoice.value
        const account = await accounts.findAccountById(confirmedReset.accountId)
        if (account === undefined) throw new Error(`the account ${confirmedReset.accountId} of a confirmed reset does not exist`)
        const acceptablePassword = checkPasswordAcceptable(password, { username: account.username, email: account.email })
        if (!acceptablePassword.ok) return fail(acceptablePassword.failure)

        const { account: changedAccount, event } = changePassword({ account, passwordHash: await passwordHasher.hashPassword(acceptablePassword.value), now })
        await accounts.saveChangedAccount(changedAccount)
        await eventPublisher.publish(event)
        await passwordResets.deletePasswordReset(confirmedReset.email)
        await attemptWindows.clearAttemptWindow(logInAttemptKeyOf(account.email))
        return succeed(undefined)
    }
}
