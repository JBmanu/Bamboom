import type { AccountId } from '../account/account.ts'
import { addDuration, durationOfDays, type Instant } from '../shared/time.ts'
import type { SessionTokenHash } from './sessionToken.ts'

/** A sign-in from one device. Plain data: it goes to the database as it is. */
export type Session = Readonly<{ tokenHash: SessionTokenHash; accountId: AccountId; expiresAt: Instant }>
/** What opening a session needs: the hash of a new token, the account and the moment. */
export type SessionOpening = Readonly<{ tokenHash: SessionTokenHash; accountId: AccountId; now: Instant }>

/** Fixed, never renewed: renewing it at each request would cost a write on the free database. */
export const SESSION_LIFETIME = durationOfDays(7)

/** A new session ends a fixed lifetime after it is opened, whatever happens in between. */
export function openSession({ tokenHash, accountId, now }: SessionOpening): Session {
    return { tokenHash, accountId, expiresAt: addDuration(now, SESSION_LIFETIME) }
}

/** Always checked here: the database deletes an expired session up to a minute late. */
export function isSessionActive(session: Session, now: Instant): boolean {
    return now < session.expiresAt
}
