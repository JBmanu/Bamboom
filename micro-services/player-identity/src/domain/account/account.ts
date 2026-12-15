import type { Branded } from '../shared/branded.ts'
import type { Instant } from '../shared/time.ts'
import type { EmailAddress } from './emailAddress.ts'
import type { Username } from './username.ts'

/** The identity of an account: never shown to players, only used between services and in the database. */
export type AccountId = Branded<string, 'AccountId'>
/** The Argon2id hash of the password, with its salt and settings: the password itself is never kept. */
export type PasswordHash = Branded<string, 'PasswordHash'>

/** Who can sign in. Plain data: it goes to the database as it is. */
export type Account = Readonly<{
    id: AccountId
    email: EmailAddress
    username: Username
    passwordHash: PasswordHash
    registeredAt: Instant
}>
/** What a registration brings: the values already checked, the hash already made and the moment it happens. */
export type Registration = Readonly<{
    id: AccountId
    email: EmailAddress
    username: Username
    passwordHash: PasswordHash
    now: Instant
}>
/** The public view of an account: the only part that leaves the service. */
export type Player = Readonly<{ username: Username; email: EmailAddress }>

/** Trusted: only the identifier generator and the database give account ids. */
export function accountIdFrom(identifier: string): AccountId {
    return identifier as AccountId
}

/** Trusted: only the password hasher and the database give hashes. */
export function passwordHashFrom(encodedHash: string): PasswordHash {
    return encodedHash as PasswordHash
}

/** The account a registration creates: the moment of registration becomes `registeredAt`. */
export function registerAccount({ id, email, username, passwordHash, now }: Registration): Account {
    return { id, email, username, passwordHash, registeredAt: now }
}

/** Lists its two fields one by one, so a field added to `Account` never leaves the service by accident. */
export function toPlayer({ username, email }: Account): Player {
    return { username, email }
}
