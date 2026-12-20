import { domainEventTypes } from '../shared/domainEvent.ts'
import type { Instant } from '../shared/time.ts'
import type { Account, PasswordHash } from './account.ts'
import type { PasswordChanged } from './events/passwordChanged.ts'

/** What changing a password needs: the new hash is already made, by the hasher. */
export type PasswordChange = Readonly<{ account: Account; passwordHash: PasswordHash; now: Instant }>
/** The account with its new hash, and the event that tells the sessions to end. */
export type ChangedPassword = Readonly<{ account: Account; event: PasswordChanged }>

/** Only the hash changes; the event is returned, not published: the use case publishes it after saving. */
export function changePassword({ account, passwordHash, now }: PasswordChange): ChangedPassword {
    return {
        account: { ...account, passwordHash },
        event: { type: domainEventTypes.passwordChanged, accountId: account.id, occurredAt: now },
    }
}
