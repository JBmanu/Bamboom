import type { Db } from 'mongodb'

/** The documents as MongoDB keeps them: dates as `Date`, so the TTL indexes can delete what is over. */
export type AccountDocument = {
    _id: string
    email: string
    username: string
    /** The nickname in lower case: the unique index is on it, so `Ada` and `ada` cannot both exist. */
    usernameKey: string
    passwordHash: string
    registeredAt: Date
}

/** `_id` is the hash of the token: a session is found by it, and the token itself is never stored. */
export type SessionDocument = { _id: string; accountId: string; expiresAt: Date }

/** `_id` is the key whose attempts are counted, such as `log-in:ada@example.com`. */
export type AttemptWindowDocument = { _id: string; attempts: number; endsAt: Date }

export const ACCOUNTS = 'accounts'
export const SESSIONS = 'sessions'
export const ATTEMPT_WINDOWS = 'attemptWindows'

/**
 * Creates the indexes the rules depend on; creating an index that exists changes nothing, so it runs at every start.
 * Unique indexes keep emails and nicknames unique across concurrent registrations; TTL indexes delete what is over.
 */
export async function prepareIdentityCollections(database: Db): Promise<void> {
    await database.collection<AccountDocument>(ACCOUNTS).createIndexes([
        { key: { email: 1 }, unique: true, name: 'unique-email' },
        { key: { usernameKey: 1 }, unique: true, name: 'unique-username-key' },
    ])
    await database.collection<SessionDocument>(SESSIONS).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'delete-when-expired' })
    await database.collection<AttemptWindowDocument>(ATTEMPT_WINDOWS).createIndex({ endsAt: 1 }, { expireAfterSeconds: 0, name: 'delete-when-over' })
}
