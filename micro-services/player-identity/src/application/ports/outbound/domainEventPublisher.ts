import type { PasswordChanged } from '../../../domain/account/events/passwordChanged.ts'

/** Every event the domain of the service can tell: one more event, one more member here. */
export type IdentityDomainEvent = PasswordChanged

/** Reacts to one kind of event. It runs before the request is answered, so a failure reaches the person as a failure. */
export type DomainEventHandler<Event extends IdentityDomainEvent> = (event: Event) => Promise<void>

/** Tells an event to whoever reacts to it. The use case calls it after saving the change the event tells. */
export type DomainEventPublisher = Readonly<{ publish: (event: IdentityDomainEvent) => Promise<void> }>
