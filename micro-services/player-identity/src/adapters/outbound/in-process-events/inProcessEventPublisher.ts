import type { DomainEventHandler, DomainEventPublisher, IdentityDomainEvent } from '../../../application/ports/outbound/domainEventPublisher.ts'

/** For each kind of event, who reacts to it: the compiler asks for a list for every kind, even an empty one. */
export type DomainEventHandlers = {
    readonly [Type in IdentityDomainEvent['type']]: ReadonlyArray<DomainEventHandler<Extract<IdentityDomainEvent, { type: Type }>>>
}

/**
 * Calls the handlers of an event one after the other, in the same process, and waits for each: a failure stops the
 * rest and reaches the use case as an exception. An outbox comes when another service listens.
 */
export function createInProcessEventPublisher(handlers: DomainEventHandlers): DomainEventPublisher {
    return {
        publish: async (event) => {
            for (const handle of handlers[event.type]) await handle(event)
        },
    }
}
