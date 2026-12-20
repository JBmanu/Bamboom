import { kebabCaseNamed } from './caseConversion.ts'
import type { Instant } from './time.ts'

/** The kinds of event the domain tells, each written once as its name. */
export const domainEventTypes = kebabCaseNamed('passwordChanged')

export type DomainEventType = (typeof domainEventTypes)[keyof typeof domainEventTypes]

/**
 * Something that happened in the domain, for whoever must react to it in another aggregate.
 * A transition returns it; the use case publishes it after saving, so nobody reacts to a change that was not kept.
 */
export type DomainEvent<Type extends DomainEventType> = Readonly<{ type: Type; occurredAt: Instant }>
