import { pino } from 'pino'
import { createIdentityApp } from './adapters/inbound/http/createIdentityApp.ts'
import { createIdentityRoutes } from './adapters/inbound/http/routes/createIdentityRoutes.ts'
import { connectToDatabase } from './adapters/outbound/mongodb/connectToDatabase.ts'
import { cancelGoogleProfile, completeGoogleProfile, fetchPendingGoogleProfile } from './application/use-cases/googleProfileUseCases.ts'
import { readConfiguration } from './configuration/readConfiguration.ts'

/** Composition root: the only file that reads the configuration and connects the adapters to the use cases. */
async function startService() {
    const configuration = readConfiguration(process.env)
    if (!configuration.ok) {
        console.error(`player-identity cannot start:\n- ${configuration.failure.join('\n- ')}`)
        process.exitCode = 1
        return
    }
    const { port, publicOrigin, database, logLevel } = configuration.value
    const logger = pino({ level: logLevel })

    const connection = await connectToDatabase(database)
    if (!connection.ok) {
        logger.fatal({ err: connection.failure.cause }, 'player-identity cannot reach its database')
        process.exitCode = 1
        return
    }

    const identityRoutes = createIdentityRoutes({ fetchPendingGoogleProfile, cancelGoogleProfile, completeGoogleProfile })
    const app = createIdentityApp({ logger, publicOrigin, identityRoutes, checksResponsesAgainstContract: false })
    const server = app.listen(port, () => logger.info({ port }, 'player-identity is listening'))

    const stopService = () => {
        logger.info('player-identity is stopping')
        server.close(() => void connection.value.disconnect())
    }
    process.once('SIGTERM', stopService)
    process.once('SIGINT', stopService)
}

await startService()
