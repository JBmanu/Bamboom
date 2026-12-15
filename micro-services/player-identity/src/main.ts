import { pino } from 'pino'
import { createIdentityApp } from './adapters/inbound/http/createIdentityApp.ts'
import { createIdentityRoutes } from './adapters/inbound/http/routes/createIdentityRoutes.ts'
import { REQUESTS_PER_IP } from './adapters/inbound/http/security/limitRequestsPerIp.ts'
import { argon2PasswordHasher, createDecoyPasswordHash } from './adapters/outbound/crypto/argon2PasswordHasher.ts'
import { sha256SessionTokenHasher } from './adapters/outbound/crypto/sha256SessionTokenHasher.ts'
import { connectToDatabase } from './adapters/outbound/mongodb/connectToDatabase.ts'
import { prepareIdentityCollections } from './adapters/outbound/mongodb/identityCollections.ts'
import { MongoAccountRepository } from './adapters/outbound/mongodb/mongoAccountRepository.ts'
import { MongoAttemptWindowRepository } from './adapters/outbound/mongodb/mongoAttemptWindowRepository.ts'
import { MongoSessionRepository } from './adapters/outbound/mongodb/mongoSessionRepository.ts'
import { randomIdentifierGenerator, randomSecretGenerator, systemClock } from './adapters/outbound/system/systemAdapters.ts'
import { cancelGoogleProfile, completeGoogleProfile, fetchPendingGoogleProfile } from './application/use-cases/googleProfileUseCases.ts'
import { createLogIn } from './application/use-cases/logIn.ts'
import { createRegister } from './application/use-cases/register.ts'
import { createFetchCurrentPlayer, createLogOut } from './application/use-cases/sessionUseCases.ts'
import { readConfiguration } from './configuration/readConfiguration.ts'

/** Composition root: the only file that reads the configuration and connects the adapters to the use cases. */
async function startService() {
    const configuration = readConfiguration(process.env)
    if (!configuration.ok) {
        console.error(`player-identity cannot start:\n- ${configuration.failure.join('\n- ')}`)
        process.exitCode = 1
        return
    }
    const { port, publicOrigin, database: databaseSettings, logLevel } = configuration.value
    const logger = pino({ level: logLevel })

    const connection = await connectToDatabase(databaseSettings)
    if (!connection.ok) {
        logger.fatal({ err: connection.failure.cause }, 'player-identity cannot reach its database')
        process.exitCode = 1
        return
    }

    const { database } = connection.value
    await prepareIdentityCollections(database)
    const ports = {
        accounts: new MongoAccountRepository(database),
        sessions: new MongoSessionRepository(database),
        attemptWindows: new MongoAttemptWindowRepository(database),
        clock: systemClock,
        identifierGenerator: randomIdentifierGenerator,
        secretGenerator: randomSecretGenerator,
        passwordHasher: argon2PasswordHasher,
        sessionTokenHasher: sha256SessionTokenHasher,
        decoyPasswordHash: await createDecoyPasswordHash(),
    }

    const identityRoutes = createIdentityRoutes({
        register: createRegister(ports),
        logIn: createLogIn(ports),
        fetchCurrentPlayer: createFetchCurrentPlayer(ports),
        logOut: createLogOut(ports),
        clock: systemClock,
        fetchPendingGoogleProfile,
        cancelGoogleProfile,
        completeGoogleProfile,
    })
    const app = createIdentityApp({ logger, publicOrigin, identityRoutes, requestsPerIp: REQUESTS_PER_IP, checksResponsesAgainstContract: false })
    const server = app.listen(port, () => logger.info({ port }, 'player-identity is listening'))

    const stopService = () => {
        logger.info('player-identity is stopping')
        server.close(() => void connection.value.disconnect())
    }
    process.once('SIGTERM', stopService)
    process.once('SIGINT', stopService)
}

await startService()
