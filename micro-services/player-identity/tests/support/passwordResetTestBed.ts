import { createInProcessEventPublisher } from '../../src/adapters/outbound/in-process-events/inProcessEventPublisher.ts'
import { createEndSessionsWhenPasswordChanged } from '../../src/application/event-handlers/endSessionsWhenPasswordChanged.ts'
import type { DomainEventPublisher } from '../../src/application/ports/outbound/domainEventPublisher.ts'
import type { Mailer } from '../../src/application/ports/outbound/mailer.ts'
import { createConfirmResetCode, createRequestResetCode, createSetNewPassword } from '../../src/application/use-cases/passwordResetUseCases.ts'
import { START } from './accountTestBed.ts'
import { CountingSecretGenerator, FakeClock, FakePasswordHasher, FakeResetCodeSigner, fakeResetTokenHasher, RecordingMailer } from './fakeTechnicalPorts.ts'
import { InMemoryAccountRepository, InMemoryAttemptWindowRepository, InMemoryPasswordResetRepository, InMemorySessionRepository } from './inMemoryRepositories.ts'

/** `clock` lets another test bed share the same time, as the routes do. */
type TestBedChoices = Readonly<{ mailer?: Mailer; eventPublisher?: (sessions: InMemorySessionRepository) => DomainEventPublisher; clock?: FakeClock }>

/** The real publisher with the real handler: setting a new password must end the sessions, as in the service. */
const publisherEndingSessions = (sessions: InMemorySessionRepository) => createInProcessEventPublisher({ 'password-changed': [createEndSessionsWhenPasswordChanged({ sessions })] })

/** The three use cases of the reset on in-memory repositories and fake ports, kept at hand to set up and to look into. */
export function createPasswordResetTestBed({ mailer = new RecordingMailer(), eventPublisher = publisherEndingSessions, clock = new FakeClock(START) }: TestBedChoices = {}) {
    const sessions = new InMemorySessionRepository()
    const ports = {
        accounts: new InMemoryAccountRepository(),
        sessions,
        passwordResets: new InMemoryPasswordResetRepository(),
        attemptWindows: new InMemoryAttemptWindowRepository(),
        clock,
        secretGenerator: new CountingSecretGenerator(),
        resetTokenHasher: fakeResetTokenHasher,
        resetCodeSigner: new FakeResetCodeSigner(),
        passwordHasher: new FakePasswordHasher(),
        mailer,
        eventPublisher: eventPublisher(sessions),
    }
    return {
        ...ports,
        requestResetCode: createRequestResetCode(ports),
        confirmResetCode: createConfirmResetCode(ports),
        setNewPassword: createSetNewPassword(ports),
    }
}

export type PasswordResetTestBed = ReturnType<typeof createPasswordResetTestBed>
