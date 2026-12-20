import { createServer } from 'node:net'
import { createTransport, type SendMailOptions } from 'nodemailer'
import { pino } from 'pino'
import { describe, expect, it } from 'vitest'
import { createNodemailerMailer, createSmtpMailer } from '../../../../src/adapters/outbound/mail/nodemailerMailer.ts'
import { fakeResetCode } from '../../../support/fakeTechnicalPorts.ts'
import { ADA } from '../../../support/testIdentities.ts'
import { validEmail } from '../../../support/validValues.ts'

const SENDER = 'Bamboom <no-reply@bamboom.test>'
const ADAS_EMAIL = validEmail(ADA.email)
const CODE = fakeResetCode(123_456)

/** What a mail holds once nodemailer has built it: the JSON transport builds it as for SMTP, but sends nothing. */
type BuiltMail = Readonly<{ from: { address: string; name: string }; to: { address: string }[]; subject: string; text: string }>

/** The mailer over the JSON transport, with the mails it built and the lines it logged kept in memory. */
function createMailerOverJson() {
    const builtMails: BuiltMail[] = []
    const logLines: string[] = []
    const jsonTransporter = createTransport({ jsonTransport: true })
    const transporter = {
        async sendMail(options: SendMailOptions) {
            const sent = await jsonTransporter.sendMail(options)
            builtMails.push(JSON.parse(sent.message))
            return sent
        },
    }
    const logger = pino({}, { write: (line: string) => logLines.push(line) })
    return { mailer: createNodemailerMailer({ transporter, from: SENDER, logger }), builtMails, logLines }
}

/** A transport that refuses every mail with `error`, as an SMTP server that turns the address down. */
function createMailerOverFailingTransport(error: Error = Object.assign(new Error(`Mail command failed for ${ADA.email}`), { code: 'EENVELOPE' })) {
    const logLines: string[] = []
    const failingTransport = {
        name: 'failing',
        version: '1',
        send(_mail: unknown, callback: (error: Error | null) => void) {
            callback(error)
        },
    }
    const logger = pino({}, { write: (line: string) => logLines.push(line) })
    return { mailer: createNodemailerMailer({ transporter: createTransport(failingTransport), from: SENDER, logger }), logLines }
}

describe('the nodemailer mailer', () => {
    it('given a code to send in English, when it is mailed, then the mail goes from the sender to the person with the code in the subject and the text', async () => {
        const { mailer, builtMails } = createMailerOverJson()

        await mailer.sendResetCode({ to: ADAS_EMAIL, code: CODE, language: 'en' })

        expect(builtMails).toEqual([
            expect.objectContaining({
                from: { address: 'no-reply@bamboom.test', name: 'Bamboom' },
                to: [{ address: ADA.email, name: '' }],
                subject: '123456 is your Bamboom reset code',
                text: expect.stringContaining('Your code to choose a new Bamboom password is 123456.'),
            }),
        ])
    })

    it('given a code to send in Italian, when it is mailed, then the subject and the text are in Italian', async () => {
        const { mailer, builtMails } = createMailerOverJson()

        await mailer.sendResetCode({ to: ADAS_EMAIL, code: CODE, language: 'it' })

        expect(builtMails[0]?.subject).toBe('123456 è il tuo codice di recupero di Bamboom')
        expect(builtMails[0]?.text).toContain('Il tuo codice per scegliere una nuova password di Bamboom è 123456.')
    })

    it.each([
        ['en', 'It works for 10 minutes.'],
        ['it', 'Vale 10 minuti.'],
    ] as const)('given a code to send in %s, when it is mailed, then the text says the code lasts the ten minutes of the domain', async (language, lifetime) => {
        const { mailer, builtMails } = createMailerOverJson()

        await mailer.sendResetCode({ to: ADAS_EMAIL, code: CODE, language })

        expect(builtMails[0]?.text).toContain(lifetime)
    })

    it('given a transport that refuses the mail, when the code is mailed, then the mailer resolves and logs the error code, never the address nor the code', async () => {
        const { mailer, logLines } = createMailerOverFailingTransport()

        await expect(mailer.sendResetCode({ to: ADAS_EMAIL, code: CODE, language: 'it' })).resolves.toBeUndefined()

        expect(logLines.map((line) => JSON.parse(line))).toEqual([
            expect.objectContaining({ level: 50, errorCode: 'EENVELOPE', language: 'it', msg: 'a reset code mail could not be sent' }),
        ])
        expect(logLines.join('')).not.toContain(ADA.email)
        expect(logLines.join('')).not.toContain('123456')
    })

    it('given an error without a code, when the code is mailed, then the log says the error is unknown', async () => {
        const { mailer, logLines } = createMailerOverFailingTransport(new Error('the connection dropped'))

        await mailer.sendResetCode({ to: ADAS_EMAIL, code: CODE, language: 'en' })

        expect(JSON.parse(logLines[0] ?? '{}')).toEqual(expect.objectContaining({ errorCode: 'unknown' }))
    })

    it('given an SMTP server nobody listens to, when the code is mailed, then the mailer resolves and logs the socket error', async () => {
        const logLines: string[] = []
        const logger = pino({}, { write: (line: string) => logLines.push(line) })
        const mailer = createSmtpMailer({ smtpUrl: `smtp://127.0.0.1:${await aClosedPort()}`, from: SENDER, logger })

        await expect(mailer.sendResetCode({ to: ADAS_EMAIL, code: CODE, language: 'en' })).resolves.toBeUndefined()

        expect(JSON.parse(logLines[0] ?? '{}')).toEqual(expect.objectContaining({ errorCode: 'ESOCKET' }))
    })
})

/** A port that was free a moment ago: a server takes it, then lets it go. */
async function aClosedPort(): Promise<number> {
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    if (address === null || typeof address === 'string') throw new Error('the server should listen on a port')
    return address.port
}
