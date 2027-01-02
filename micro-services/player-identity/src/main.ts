import type { Server } from 'node:http'
import { pino } from 'pino'
import { FAILED_LOG_INS_PER_IP, REGISTRATIONS_PER_IP, REQUESTS_PER_IP } from './adapters/inbound/http/security/limitRequestsPerIp.ts'
import { createSmtpMailer } from './adapters/outbound/mail/nodemailerMailer.ts'
import { connectToDatabase } from './adapters/outbound/mongodb/connectToDatabase.ts'
import { randomSecretGenerator } from './adapters/outbound/system/systemAdapters.ts'
import { composeIdentityService } from './composeIdentityService.ts'
import { readConfiguration } from './configuration/readConfiguration.ts'

/** Stops taking connections and resolves once the open ones are answered. */
function closeServer(server: Server): Promise<void> {
    return new Promise((resolve) => server.close(() => resolve()))
}

/** Composition root: the only file that reads the configuration; the wiring itself is `composeIdentityService`. */
async function startService() {
    const configuration = readConfiguration(process.env)
    if (!configuration.ok) {
        console.error(`player-identity cannot start:\n- ${configuration.failure.join('\n- ')}`)
        process.exitCode = 1
        return
    }
    const { port, internalPort, publicOrigin, database: databaseSettings, logLevel, resetCodeSecret, mail, trustedProxyHops } = configuration.value
    const logger = pino({ level: logLevel })

    const connection = await connectToDatabase(databaseSettings)
    if (!connection.ok) {
        logger.fatal({ err: connection.failure.cause }, 'player-identity cannot reach its database')
        process.exitCode = 1
        return
    }

    const { publicApp, internalApp } = await composeIdentityService({
        database: connection.value.database,
        logger,
        publicOrigin,
        resetCodeSecret,
        trustedProxyHops,
        mailer: createSmtpMailer({ smtpUrl: mail.smtpUrl, from: mail.from, logger }),
        secretGenerator: randomSecretGenerator,
        ipLimits: { failedLogIns: FAILED_LOG_INS_PER_IP, registrations: REGISTRATIONS_PER_IP },
        requestsPerIp: REQUESTS_PER_IP,
        checksResponsesAgainstContract: false,
    })
    const server = publicApp.listen(port, () => logger.info({ port }, 'player-identity is listening'))
    const internalServer = internalApp.listen(internalPort, () => logger.info({ port: internalPort }, 'player-identity answers the other services'))

    const stopService = () => {
        logger.info('player-identity is stopping')
        // The database closes last, once neither app can still be answering a request.
        void Promise.all([closeServer(server), closeServer(internalServer)]).then(() => connection.value.disconnect())
    }
    process.once('SIGTERM', stopService)
    process.once('SIGINT', stopService)
}

await startService()
