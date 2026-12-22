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

/** What every phase of a reset keeps. `_id` is the email: one reset for each email, a new request replaces it. */
type PasswordResetDocumentBase = { _id: string; tokenHash: string; requestedAt: Date; keptUntil: Date }

/** `accountId` is absent for an email nobody uses: MongoDB would store `undefined` as `null`. */
export type RequestedPasswordResetDocument = PasswordResetDocumentBase & {
    phase: 'requested'
    accountId?: string
    codeHash: string
    codeExpiresAt: Date
    wrongCodeCount: number
}
export type ConfirmedPasswordResetDocument = PasswordResetDocumentBase & { phase: 'confirmed'; accountId: string; proofExpiresAt: Date }
export type PasswordResetDocument = RequestedPasswordResetDocument | ConfirmedPasswordResetDocument

/** `_id` is the key whose attempts are counted, such as `log-in:ada@example.com`. */
export type AttemptWindowDocument = { _id: string; attempts: number; endsAt: Date }

export const ACCOUNTS = 'accounts'
export const SESSIONS = 'sessions'
export const ATTEMPT_WINDOWS = 'attemptWindows'
export const PASSWORD_RESETS = 'passwordResets'

/**
 * Creates the indexes the rules depend on; creating an index that exists changes nothing, so it runs at every start.
 * Unique indexes keep emails and nicknames unique across concurrent registrations; TTL indexes delete what is over.
 */
export async function prepareIdentityCollections(database: Db): Promise<void> {
    await database.collection<AccountDocument>(ACCOUNTS).createIndexes([
        { key: { email: 1 }, unique: true, name: 'unique-email' },
        { key: { usernameKey: 1 }, unique: true, name: 'unique-username-key' },
    ])
    await database.collection<SessionDocument>(SESSIONS).createIndexes([
        { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: 'delete-when-expired' },
        { key: { accountId: 1 }, name: 'find-by-account' },
    ])
    await database.collection<AttemptWindowDocument>(ATTEMPT_WINDOWS).createIndex({ endsAt: 1 }, { expireAfterSeconds: 0, name: 'delete-when-over' })
    await database.collection<PasswordResetDocument>(PASSWORD_RESETS).createIndexes([
        { key: { tokenHash: 1 }, unique: true, name: 'unique-token-hash' },
        { key: { keptUntil: 1 }, expireAfterSeconds: 0, name: 'delete-when-no-longer-kept' },
    ])
}
