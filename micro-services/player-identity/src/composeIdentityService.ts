import type { Logger } from 'pino'
import { createIdentityApp } from './adapters/inbound/http/createIdentityApp.ts'
import { createInternalApp, REQUESTS_PER_CALLER } from './adapters/inbound/http/internal/createInternalApp.ts'
import { createIdentityRoutes } from './adapters/inbound/http/routes/createIdentityRoutes.ts'
import type { IpLimits } from './adapters/inbound/http/security/limitRequestsPerIp.ts'
import { argon2PasswordHasher, createDecoyPasswordHash } from './adapters/outbound/crypto/argon2PasswordHasher.ts'
import { createHmacResetCodeSigner } from './adapters/outbound/crypto/hmacResetCodeSigner.ts'
import { sha256ResetTokenHasher } from './adapters/outbound/crypto/sha256ResetTokenHasher.ts'
import { sha256SessionTokenHasher } from './adapters/outbound/crypto/sha256SessionTokenHasher.ts'
import { createInProcessEventPublisher } from './adapters/outbound/in-process-events/inProcessEventPublisher.ts'
import type { DatabaseConnection } from './adapters/outbound/mongodb/connectToDatabase.ts'
import { prepareIdentityCollections } from './adapters/outbound/mongodb/identityCollections.ts'
import { MongoAccountRepository } from './adapters/outbound/mongodb/mongoAccountRepository.ts'
import { MongoAttemptWindowRepository } from './adapters/outbound/mongodb/mongoAttemptWindowRepository.ts'
import { MongoPasswordResetRepository } from './adapters/outbound/mongodb/mongoPasswordResetRepository.ts'
import { MongoSessionRepository } from './adapters/outbound/mongodb/mongoSessionRepository.ts'
import { randomIdentifierGenerator, systemClock } from './adapters/outbound/system/systemAdapters.ts'
import { createEndSessionsWhenPasswordChanged } from './application/event-handlers/endSessionsWhenPasswordChanged.ts'
import type { Mailer } from './application/ports/outbound/mailer.ts'
import type { SecretGenerator } from './application/ports/outbound/technicalPorts.ts'
import { cancelGoogleProfile, completeGoogleProfile, fetchPendingGoogleProfile } from './application/use-cases/googleProfileUseCases.ts'
import { createLogIn } from './application/use-cases/logIn.ts'
import { createConfirmResetCode, createRequestResetCode, createSetNewPassword } from './application/use-cases/passwordResetUseCases.ts'
import { createRegister } from './application/use-cases/register.ts'
import { createFetchCurrentPlayer, createIdentifyCurrentPlayer, createLogOut } from './application/use-cases/sessionUseCases.ts'
import type { AttemptRule } from './domain/attempt-limits/attemptWindow.ts'

/**
 * What the running service and the contract server of the tests may choose differently.
 * The rest of the wiring is the same for both, so the contract is checked against the service as it runs.
 */
export type IdentityServiceChoices = Readonly<{
    database: DatabaseConnection['database']
    logger: Logger
    publicOrigin: string
    resetCodeSecret: string
    trustedProxyHops: number
    mailer: Mailer
    secretGenerator: SecretGenerator
    ipLimits: IpLimits
    requestsPerIp: AttemptRule
    checksResponsesAgainstContract: boolean
}>

export type IdentityService = Readonly<{
    publicApp: ReturnType<typeof createIdentityApp>
    internalApp: ReturnType<typeof createInternalApp>
}>

/** Prepares the collections, connects the adapters to the use cases and builds the public app and the internal one. */
export async function composeIdentityService(choices: IdentityServiceChoices): Promise<IdentityService> {
    const { database, logger, secretGenerator, checksResponsesAgainstContract } = choices
    await prepareIdentityCollections(database)
    const sessions = new MongoSessionRepository(database)
    const ports = {
        accounts: new MongoAccountRepository(database),
        sessions,
        passwordResets: new MongoPasswordResetRepository(database),
        attemptWindows: new MongoAttemptWindowRepository(database),
        clock: systemClock,
        identifierGenerator: randomIdentifierGenerator,
        secretGenerator,
        passwordHasher: argon2PasswordHasher,
        sessionTokenHasher: sha256SessionTokenHasher,
        decoyPasswordHash: await createDecoyPasswordHash(),
        resetTokenHasher: sha256ResetTokenHasher,
        resetCodeSigner: createHmacResetCodeSigner(choices.resetCodeSecret),
        mailer: choices.mailer,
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
        ipLimits: choices.ipLimits,
        fetchPendingGoogleProfile,
        cancelGoogleProfile,
        completeGoogleProfile,
    })
    const publicApp = createIdentityApp({
        logger,
        publicOrigin: choices.publicOrigin,
        identityRoutes,
        requestsPerIp: choices.requestsPerIp,
        trustedProxyHops: choices.trustedProxyHops,
        checksResponsesAgainstContract,
    })
    const internalApp = createInternalApp({
        logger,
        identifyCurrentPlayer: createIdentifyCurrentPlayer(ports),
        requestsPerCaller: REQUESTS_PER_CALLER,
        checksResponsesAgainstContract,
    })
    return { publicApp, internalApp }
}
