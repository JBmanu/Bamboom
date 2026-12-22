import type { Server } from 'node:http'
import { pino } from 'pino'
import { createIdentityApp } from './adapters/inbound/http/createIdentityApp.ts'
import { createInternalApp, REQUESTS_PER_CALLER } from './adapters/inbound/http/internal/createInternalApp.ts'
import { createIdentityRoutes } from './adapters/inbound/http/routes/createIdentityRoutes.ts'
import { FAILED_LOG_INS_PER_IP, REGISTRATIONS_PER_IP, REQUESTS_PER_IP } from './adapters/inbound/http/security/limitRequestsPerIp.ts'
import { argon2PasswordHasher, createDecoyPasswordHash } from './adapters/outbound/crypto/argon2PasswordHasher.ts'
import { createHmacResetCodeSigner } from './adapters/outbound/crypto/hmacResetCodeSigner.ts'
import { sha256ResetTokenHasher } from './adapters/outbound/crypto/sha256ResetTokenHasher.ts'
import { sha256SessionTokenHasher } from './adapters/outbound/crypto/sha256SessionTokenHasher.ts'
import { createInProcessEventPublisher } from './adapters/outbound/in-process-events/inProcessEventPublisher.ts'
import { createSmtpMailer } from './adapters/outbound/mail/nodemailerMailer.ts'
import { connectToDatabase } from './adapters/outbound/mongodb/connectToDatabase.ts'
import { prepareIdentityCollections } from './adapters/outbound/mongodb/identityCollections.ts'
import { MongoAccountRepository } from './adapters/outbound/mongodb/mongoAccountRepository.ts'
import { MongoAttemptWindowRepository } from './adapters/outbound/mongodb/mongoAttemptWindowRepository.ts'
import { MongoPasswordResetRepository } from './adapters/outbound/mongodb/mongoPasswordResetRepository.ts'
import { MongoSessionRepository } from './adapters/outbound/mongodb/mongoSessionRepository.ts'
import { randomIdentifierGenerator, randomSecretGenerator, systemClock } from './adapters/outbound/system/systemAdapters.ts'
import { createEndSessionsWhenPasswordChanged } from './application/event-handlers/endSessionsWhenPasswordChanged.ts'
import { cancelGoogleProfile, completeGoogleProfile, fetchPendingGoogleProfile } from './application/use-cases/googleProfileUseCases.ts'
import { createLogIn } from './application/use-cases/logIn.ts'
import { createConfirmResetCode, createRequestResetCode, createSetNewPassword } from './application/use-cases/passwordResetUseCases.ts'
import { createRegister } from './application/use-cases/register.ts'
import { createFetchCurrentPlayer, createIdentifyCurrentPlayer, createLogOut } from './application/use-cases/sessionUseCases.ts'
import { readConfiguration } from './configuration/readConfiguration.ts'

/** Stops taking connections and resolves once the open ones are answered. */
function closeServer(server: Server): Promise<void> {
    return new Promise((resolve) => server.close(() => resolve()))
}

/** Composition root: the only file that reads the configuration and connects the adapters to the use cases. */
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

    const { database } = connection.value
    await prepareIdentityCollections(database)
    const sessions = new MongoSessionRepository(database)
    const ports = {
        accounts: new MongoAccountRepository(database),
        sessions,
        passwordResets: new MongoPasswordResetRepository(database),
        attemptWindows: new MongoAttemptWindowRepository(database),
        clock: systemClock,
        identifierGenerator: randomIdentifierGenerator,
        secretGenerator: randomSecretGenerator,
        passwordHasher: argon2PasswordHasher,
        sessionTokenHasher: sha256SessionTokenHasher,
        decoyPasswordHash: await createDecoyPasswordHash(),
        resetTokenHasher: sha256ResetTokenHasher,
        resetCodeSigner: createHmacResetCodeSigner(resetCodeSecret),
        mailer: createSmtpMailer({ smtpUrl: mail.smtpUrl, from: mail.from, logger }),
        eventPublisher: createInProcessEventPublisher({ 'password-changed': [createEndSessionsWhenPasswordChanged({ sessions })] }),
    }

    const identityRoutes = createIdentityRoutes({
        register: createRegister(ports),
        logIn: createLogIn(ports),
        fetchCurrentPlayer: createFetchCurrentPlayer(ports),
        logOut: createLogOut(ports),
        requestResetCode: createRequestResetCode(ports),
        confirmResetCode: createConfirmResetCode(ports),
        setNewPassword: createSetNewPassword(ports),
        clock: systemClock,
        ipLimits: { failedLogIns: FAILED_LOG_INS_PER_IP, registrations: REGISTRATIONS_PER_IP },
        fetchPendingGoogleProfile,
        cancelGoogleProfile,
        completeGoogleProfile,
    })
    const app = createIdentityApp({ logger, publicOrigin, identityRoutes, requestsPerIp: REQUESTS_PER_IP, trustedProxyHops, checksResponsesAgainstContract: false })
    const server = app.listen(port, () => logger.info({ port }, 'player-identity is listening'))
    const internalApp = createInternalApp({
        logger,
        identifyCurrentPlayer: createIdentifyCurrentPlayer(ports),
        requestsPerCaller: REQUESTS_PER_CALLER,
        checksResponsesAgainstContract: false,
    })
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
