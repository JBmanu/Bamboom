import type { PasswordChanged } from '../../domain/account/events/passwordChanged.ts'
import type { SessionRepository } from '../../domain/session/sessionRepository.ts'
import type { DomainEventHandler } from '../ports/outbound/domainEventPublisher.ts'

export type SessionEndingDependencies = Readonly<{ sessions: SessionRepository }>

/** A new password ends every session of the account, on every device: whoever stole one loses it (D18). */
export function createEndSessionsWhenPasswordChanged({ sessions }: SessionEndingDependencies): DomainEventHandler<PasswordChanged> {
    return (event) => sessions.deleteSessionsOfAccount(event.accountId)
}
