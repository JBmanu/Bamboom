import { describe, expect, it } from 'vitest'
import { readConfiguration } from '../../src/configuration/readConfiguration.ts'
import { fail, succeed } from '../../src/domain/shared/errors/result.ts'
import { DATABASE_PASSWORD } from '../support/testIdentities.ts'

const DATABASE_URI_WITH_PASSWORD = `mongodb+srv://identity:${DATABASE_PASSWORD}@cluster.example.net`
const WRONG_PORT = 'PORT must be a port number'
const WRONG_INTERNAL_PORT = 'INTERNAL_PORT must be a port number other than PORT'
const WRONG_ORIGIN = 'PUBLIC_ORIGIN must be an origin, such as https://localhost:5173'
const WRONG_DATABASE_URI = 'MONGODB_URI must be a mongodb:// or mongodb+srv:// address'
const RESET_CODE_SECRET = 'a-secret-of-the-tests-at-least-32-characters'
const WRONG_RESET_CODE_SECRET = 'RESET_CODE_SECRET must be at least 32 characters long'
const SMTP_URL = 'smtp://127.0.0.1:1025'
const MAIL_FROM = 'Bamboom <no-reply@bamboom.test>'
const WRONG_SMTP_URL = 'SMTP_URL must be an smtp:// or smtps:// address, such as smtp://127.0.0.1:1025'
const WRONG_MAIL_FROM = 'MAIL_FROM must be the sender of the mails, such as Bamboom <no-reply@bamboom.example>'
const WRONG_TRUSTED_PROXY_HOPS = 'TRUSTED_PROXY_HOPS must be the number of proxies in front of the service, such as 2'
const REQUIRED_VARIABLES = { PUBLIC_ORIGIN: 'https://localhost:5173', MONGODB_URI: DATABASE_URI_WITH_PASSWORD, RESET_CODE_SECRET, SMTP_URL, MAIL_FROM, TRUSTED_PROXY_HOPS: '2' }

describe('readConfiguration', () => {
    it('given only the required variables, when they are read, then the others take their defaults', () => {
        expect(readConfiguration(REQUIRED_VARIABLES)).toEqual(
            succeed({
                port: 3000,
                internalPort: 3100,
                publicOrigin: 'https://localhost:5173',
                database: { uri: DATABASE_URI_WITH_PASSWORD, name: 'player-identity' },
                logLevel: 'info',
                resetCodeSecret: RESET_CODE_SECRET,
                mail: { smtpUrl: SMTP_URL, from: MAIL_FROM },
                trustedProxyHops: 2,
            }),
        )
    })

    it('given every variable, when they are read, then each one is used', () => {
        const environment = { ...REQUIRED_VARIABLES, PORT: '3100', INTERNAL_PORT: '3200', MONGODB_DATABASE: 'another-database', LOG_LEVEL: 'silent' }

        expect(readConfiguration(environment)).toEqual(
            succeed({
                port: 3100,
                internalPort: 3200,
                publicOrigin: 'https://localhost:5173',
                database: { uri: DATABASE_URI_WITH_PASSWORD, name: 'another-database' },
                logLevel: 'silent',
                resetCodeSecret: RESET_CODE_SECRET,
                mail: { smtpUrl: SMTP_URL, from: MAIL_FROM },
                trustedProxyHops: 2,
            }),
        )
    })

    it.each([
        ['PORT', 'not-a-number', WRONG_PORT],
        ['PORT', '70000', WRONG_PORT],
        ['PORT', '0', WRONG_PORT],
        ['PORT', '30.5', WRONG_PORT],
        ['INTERNAL_PORT', 'not-a-number', WRONG_INTERNAL_PORT],
        ['INTERNAL_PORT', '70000', WRONG_INTERNAL_PORT],
        ['INTERNAL_PORT', '3000', WRONG_INTERNAL_PORT],
        ['PUBLIC_ORIGIN', undefined, WRONG_ORIGIN],
        ['PUBLIC_ORIGIN', 'localhost:5173', WRONG_ORIGIN],
        ['PUBLIC_ORIGIN', 'https://localhost:5173/', WRONG_ORIGIN],
        ['MONGODB_URI', undefined, WRONG_DATABASE_URI],
        ['MONGODB_URI', 'postgres://localhost', WRONG_DATABASE_URI],
        ['MONGODB_URI', 'mongodb://', WRONG_DATABASE_URI],
        ['RESET_CODE_SECRET', undefined, WRONG_RESET_CODE_SECRET],
        ['RESET_CODE_SECRET', 'one-character-short-of-32-chars', WRONG_RESET_CODE_SECRET],
        ['SMTP_URL', undefined, WRONG_SMTP_URL],
        ['SMTP_URL', 'http://127.0.0.1:1025', WRONG_SMTP_URL],
        ['SMTP_URL', '127.0.0.1:1025', WRONG_SMTP_URL],
        ['MAIL_FROM', undefined, WRONG_MAIL_FROM],
        ['MAIL_FROM', 'Bamboom', WRONG_MAIL_FROM],
        ['TRUSTED_PROXY_HOPS', undefined, WRONG_TRUSTED_PROXY_HOPS],
        ['TRUSTED_PROXY_HOPS', '', WRONG_TRUSTED_PROXY_HOPS],
        ['TRUSTED_PROXY_HOPS', '-1', WRONG_TRUSTED_PROXY_HOPS],
        ['TRUSTED_PROXY_HOPS', '1.5', WRONG_TRUSTED_PROXY_HOPS],
        ['TRUSTED_PROXY_HOPS', 'true', WRONG_TRUSTED_PROXY_HOPS],
        ['LOG_LEVEL', 'verbose', 'LOG_LEVEL must be one of fatal, error, warn, info, debug, trace, silent'],
    ])('given %s set to %s, when it is read, then the service is told what is wrong', (variable, value, message) => {
        expect(readConfiguration({ ...REQUIRED_VARIABLES, [variable]: value })).toEqual(fail([message]))
    })

    it('given several wrong variables, when they are read, then all of them are reported at once', () => {
        const result = readConfiguration({ PORT: 'x', LOG_LEVEL: 'verbose' })

        expect(result.ok ? [] : result.failure).toHaveLength(8)
    })

    it('given a wrong database address with a password, when it is reported, then the password is not repeated', () => {
        const result = readConfiguration({ ...REQUIRED_VARIABLES, MONGODB_URI: `mysql://root:${DATABASE_PASSWORD}@db` })

        expect(JSON.stringify(result)).not.toContain(DATABASE_PASSWORD)
    })

    it('given an SMTP address with a password but a wrong scheme, when it is reported, then the password is not repeated', () => {
        const result = readConfiguration({ ...REQUIRED_VARIABLES, SMTP_URL: `http://mailer:${DATABASE_PASSWORD}@smtp.example.net` })

        expect(JSON.stringify(result)).not.toContain(DATABASE_PASSWORD)
    })

    it('given a secure SMTP address, when it is read, then it is accepted', () => {
        const secureSmtpUrl = 'smtps://mailer:secret@smtp.example.net:465'

        expect(readConfiguration({ ...REQUIRED_VARIABLES, SMTP_URL: secureSmtpUrl })).toEqual(
            expect.objectContaining({ ok: true, value: expect.objectContaining({ mail: { smtpUrl: secureSmtpUrl, from: MAIL_FROM } }) }),
        )
    })

    it('given a reset code secret too short, when it is reported, then the secret itself is not repeated', () => {
        const result = readConfiguration({ ...REQUIRED_VARIABLES, RESET_CODE_SECRET: 'too-short-secret' })

        expect(JSON.stringify(result)).not.toContain('too-short-secret')
    })

    it('given no proxy in front of the service, when 0 hops are read, then they are accepted', () => {
        expect(readConfiguration({ ...REQUIRED_VARIABLES, TRUSTED_PROXY_HOPS: '0' })).toEqual(
            expect.objectContaining({ ok: true, value: expect.objectContaining({ trustedProxyHops: 0 }) }),
        )
    })

    it('given a reset code secret of exactly 32 characters, when it is read, then it is accepted', () => {
        const secretOf32Characters = 'x'.repeat(32)

        expect(readConfiguration({ ...REQUIRED_VARIABLES, RESET_CODE_SECRET: secretOf32Characters })).toEqual(
            expect.objectContaining({ ok: true, value: expect.objectContaining({ resetCodeSecret: secretOf32Characters }) }),
        )
    })
})
