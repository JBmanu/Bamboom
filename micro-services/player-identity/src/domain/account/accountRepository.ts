import type { Failure } from '../shared/errors/failures.ts'
import type { Result } from '../shared/errors/result.ts'
import type { Account, AccountId } from './account.ts'
import type { EmailAddress } from './emailAddress.ts'

/** Another account already holds the email or the nickname, whatever its letter case. */
export type AccountAlreadyExists = Failure<'emailAlreadyRegistered' | 'usernameAlreadyTaken'>

/**
 * Where accounts are kept. A port owned by the domain: the domain says what it needs, an adapter says how.
 * Unique emails and nicknames are a rule over all accounts, so only the store can keep it, with its unique indexes.
 */
export type AccountRepository = Readonly<{
    /** Refuses a duplicate at the moment of saving: checking first and saving after would let two registrations through. */
    saveNewAccount: (account: Account) => Promise<Result<void, AccountAlreadyExists>>
    findAccountByEmail: (email: EmailAddress) => Promise<Account | undefined>
    findAccountById: (id: AccountId) => Promise<Account | undefined>
    /** Saves an account that already exists, such as one with a new password. */
    saveChangedAccount: (account: Account) => Promise<void>
}>
