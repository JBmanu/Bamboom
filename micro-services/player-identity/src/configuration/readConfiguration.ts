import { fail, type Result, succeed } from '../domain/shared/errors/result.ts'

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const
type LogLevel = (typeof LOG_LEVELS)[number]

export type Configuration = Readonly<{
    port: number
    /** Where the other services ask who owns a session: published only inside the network of the services. */
    internalPort: number
    /** The only origin allowed to change data, such as `https://localhost:5173`. */
    publicOrigin: string
    database: Readonly<{ uri: string; name: string }>
    logLevel: LogLevel
    /** The key of the HMAC of the reset codes: changing it makes the codes in progress useless. */
    resetCodeSecret: string
    /** Where the mails leave from (Mailpit while developing) and the sender the person reads. */
    mail: Readonly<{ smtpUrl: string; from: string }>
    /** The proxies in front of the service: 2 behind nginx and the gateway, and in development behind Vite and the gateway. */
    trustedProxyHops: number
}>

/** One environment variable read: its value, or what is wrong with it. The message never repeats the value, which can hold a password. */
type Reading<Value> = Result<Value, string>

function readPort(rawPort = '3000'): Reading<number> {
    const port = Number(rawPort)
    return Number.isInteger(port) && port > 0 && port < 65_536 ? succeed(port) : fail('PORT must be a port number')
}

/** Two apps on one port would answer each other's routes: the internal one must have its own. */
function readInternalPort(rawPort = '3100', publicPort: Reading<number>): Reading<number> {
    const port = Number(rawPort)
    const isOtherPort = Number.isInteger(port) && port > 0 && port < 65_536 && !(publicPort.ok && publicPort.value === port)
    return isOtherPort ? succeed(port) : fail('INTERNAL_PORT must be a port number other than PORT')
}

function readPublicOrigin(rawOrigin: string | undefined): Reading<string> {
    const isOrigin = rawOrigin !== undefined && URL.canParse(rawOrigin) && new URL(rawOrigin).origin === rawOrigin
    return isOrigin ? succeed(rawOrigin) : fail('PUBLIC_ORIGIN must be an origin, such as https://localhost:5173')
}

function readDatabaseUri(rawUri: string | undefined): Reading<string> {
    const isMongodbUri = rawUri !== undefined && /^mongodb(\+srv)?:\/\/./.test(rawUri)
    return isMongodbUri ? succeed(rawUri) : fail('MONGODB_URI must be a mongodb:// or mongodb+srv:// address')
}

function readLogLevel(rawLevel = 'info'): Reading<LogLevel> {
    const level = LOG_LEVELS.find((knownLevel) => knownLevel === rawLevel)
    return level !== undefined ? succeed(level) : fail(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}`)
}

/** 256 bits written as text: shorter keys weaken the HMAC of the reset codes. */
const SHORTEST_RESET_CODE_SECRET = 32

function readResetCodeSecret(rawSecret: string | undefined): Reading<string> {
    const isLongEnough = rawSecret !== undefined && rawSecret.length >= SHORTEST_RESET_CODE_SECRET
    return isLongEnough ? succeed(rawSecret) : fail(`RESET_CODE_SECRET must be at least ${SHORTEST_RESET_CODE_SECRET} characters long`)
}

function readSmtpUrl(rawUrl: string | undefined): Reading<string> {
    const isSmtpUrl = rawUrl !== undefined && URL.canParse(rawUrl) && ['smtp:', 'smtps:'].includes(new URL(rawUrl).protocol)
    return isSmtpUrl ? succeed(rawUrl) : fail('SMTP_URL must be an smtp:// or smtps:// address, such as smtp://127.0.0.1:1025')
}

/** An address, with or without a name in front: the SMTP server is the real check. */
function readMailSender(rawSender: string | undefined): Reading<string> {
    const isSender = rawSender !== undefined && /\S@\S/.test(rawSender)
    return isSender ? succeed(rawSender) : fail('MAIL_FROM must be the sender of the mails, such as Bamboom <no-reply@bamboom.example>')
}

/** No default: a wrong number either blocks every player together or lets a client choose the address that is counted. */
function readTrustedProxyHops(rawHops: string | undefined): Reading<number> {
    const hops = Number(rawHops)
    const isHopCount = rawHops !== undefined && rawHops.trim() !== '' && Number.isInteger(hops) && hops >= 0
    return isHopCount ? succeed(hops) : fail('TRUSTED_PROXY_HOPS must be the number of proxies in front of the service, such as 2')
}

/** Reads the settings once, at start-up: every wrong variable is reported together, so one restart fixes them all. */
export function readConfiguration(environment: Readonly<Record<string, string | undefined>>): Result<Configuration, readonly string[]> {
    const port = readPort(environment.PORT)
    const internalPort = readInternalPort(environment.INTERNAL_PORT, port)
    const publicOrigin = readPublicOrigin(environment.PUBLIC_ORIGIN)
    const databaseUri = readDatabaseUri(environment.MONGODB_URI)
    const logLevel = readLogLevel(environment.LOG_LEVEL)
    const resetCodeSecret = readResetCodeSecret(environment.RESET_CODE_SECRET)
    const smtpUrl = readSmtpUrl(environment.SMTP_URL)
    const mailSender = readMailSender(environment.MAIL_FROM)
    const trustedProxyHops = readTrustedProxyHops(environment.TRUSTED_PROXY_HOPS)
    if (!port.ok || !internalPort.ok || !publicOrigin.ok || !databaseUri.ok || !logLevel.ok || !resetCodeSecret.ok || !smtpUrl.ok || !mailSender.ok || !trustedProxyHops.ok) {
        const readings = [port, internalPort, publicOrigin, databaseUri, logLevel, resetCodeSecret, smtpUrl, mailSender, trustedProxyHops]
        return fail(readings.flatMap((reading) => (reading.ok ? [] : [reading.failure])))
    }
    return succeed({
        port: port.value,
        internalPort: internalPort.value,
        publicOrigin: publicOrigin.value,
        database: { uri: databaseUri.value, name: environment.MONGODB_DATABASE ?? 'player-identity' },
        logLevel: logLevel.value,
        resetCodeSecret: resetCodeSecret.value,
        mail: { smtpUrl: smtpUrl.value, from: mailSender.value },
        trustedProxyHops: trustedProxyHops.value,
    })
}
