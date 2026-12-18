import type { DomainEvent, domainEventTypes } from '../../shared/domainEvent.ts'
import type { AccountId } from '../account.ts'

/** The password of an account changed: every session opened with the old one must end (D18). */
export type PasswordChanged = DomainEvent<typeof domainEventTypes.passwordChanged> & Readonly<{ accountId: AccountId }>
