import type { AccountId } from '../account/account.ts'
import type { Session } from './session.ts'
import type { SessionTokenHash } from './sessionToken.ts'

/** Where open sessions are kept, under the hash of their token: the token itself is never stored. */
export type SessionRepository = Readonly<{
    saveSession: (session: Session) => Promise<void>
    /** May give a session that has just expired: the store deletes it up to a minute late, so the caller checks `expiresAt`. */
    findSessionByTokenHash: (tokenHash: SessionTokenHash) => Promise<Session | undefined>
    deleteSession: (tokenHash: SessionTokenHash) => Promise<void>
    /** Ends every session of an account, on every device: after a new password, none opened before may stay. */
    deleteSessionsOfAccount: (accountId: AccountId) => Promise<void>
}>
