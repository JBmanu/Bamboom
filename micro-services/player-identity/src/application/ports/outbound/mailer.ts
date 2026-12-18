import type { EmailAddress } from '../../../domain/account/emailAddress.ts'
import type { ResetCode } from '../../../domain/password-reset/resetCode.ts'

/** The languages the mails are written in, the first one by default: the order is the preference of the service. */
export const mailLanguages = ['en', 'it'] as const

export type MailLanguage = (typeof mailLanguages)[number]

/** A reset code to send: to whom, which code and in which language. */
export type ResetCodeMail = Readonly<{ to: EmailAddress; code: ResetCode; language: MailLanguage }>

/** Sends the mails of the service. */
export type Mailer = Readonly<{
    /** Never rejects: a mail that cannot leave is logged by the adapter, and the person gets the same answer (D8). */
    sendResetCode: (mail: ResetCodeMail) => Promise<void>
}>
