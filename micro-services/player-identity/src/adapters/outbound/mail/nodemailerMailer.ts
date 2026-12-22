import { createTransport, type Transporter } from 'nodemailer'
import type { Logger } from 'pino'
import type { Mailer } from '../../../application/ports/outbound/mailer.ts'
import { resetCodeMailTexts } from './resetCodeMailTexts.ts'

/** Only the part of a nodemailer transporter the mailer uses: the tests give one over the JSON transport. */
export type MailTransporter = Pick<Transporter, 'sendMail'>

export type NodemailerMailerSettings = Readonly<{
    transporter: MailTransporter
    /** The sender the person reads, such as `Bamboom <no-reply@bamboom.example>`. */
    from: string
    logger: Logger
}>

/** The code of a nodemailer error (`ECONNECTION`, `EENVELOPE`…): its message can repeat the address, which is not logged. */
function errorCodeOf(error: unknown): string {
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    return typeof code === 'string' ? code : 'unknown'
}

/** The mails of the service over any nodemailer transporter. */
export function createNodemailerMailer({ transporter, from, logger }: NodemailerMailerSettings): Mailer {
    return {
        async sendResetCode({ to, code, language }) {
            const { subject, text } = resetCodeMailTexts[language](code)
            try {
                await transporter.sendMail({ from, to, subject, text })
            } catch (error) {
                // Never the code nor the address in the log: the first opens the account, the second tells who asked.
                logger.error({ errorCode: errorCodeOf(error), language }, 'a reset code mail could not be sent')
            }
        },
    }
}

/** The mailer of the service: SMTP at `smtpUrl` (Mailpit while developing). */
export function createSmtpMailer({ smtpUrl, ...settings }: Omit<NodemailerMailerSettings, 'transporter'> & Readonly<{ smtpUrl: string }>): Mailer {
    return createNodemailerMailer({ ...settings, transporter: createTransport(smtpUrl) })
}
