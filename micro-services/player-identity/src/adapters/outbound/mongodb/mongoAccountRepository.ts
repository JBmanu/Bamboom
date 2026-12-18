import { type Collection, type Db, MongoServerError } from 'mongodb'
import { type Account, type AccountId, accountIdFrom, passwordHashFrom } from '../../../domain/account/account.ts'
import type { AccountAlreadyExists, AccountRepository } from '../../../domain/account/accountRepository.ts'
import { createEmailAddress, type EmailAddress } from '../../../domain/account/emailAddress.ts'
import { createUsername, usernameKeyOf } from '../../../domain/account/username.ts'
import { awaitAsResult } from '../../../domain/shared/errors/exceptionBoundary.ts'
import { failures } from '../../../domain/shared/errors/failures.ts'
import { fail, type Result, succeed } from '../../../domain/shared/errors/result.ts'
import { instantAt } from '../../../domain/shared/time.ts'
import { ACCOUNTS, type AccountDocument } from './identityCollections.ts'

const DUPLICATE_KEY = 11000

/** Which unique index refused the document, if a duplicate is what failed. */
function duplicatedFieldOf(cause: unknown): string | undefined {
    if (!(cause instanceof MongoServerError) || cause.code !== DUPLICATE_KEY) return undefined
    return Object.keys(cause.keyPattern ?? {})[0]
}

function toDocument(account: Account): AccountDocument {
    return {
        _id: account.id,
        email: account.email,
        username: account.username,
        usernameKey: usernameKeyOf(account.username),
        passwordHash: account.passwordHash,
        registeredAt: new Date(account.registeredAt),
    }
}

/** The stored values are checked again: a document that breaks the rules is a fault of the data, not an answer. */
function toAccount(document: AccountDocument): Account {
    const email = createEmailAddress(document.email)
    const username = createUsername(document.username)
    if (!email.ok || !username.ok) throw new Error(`the stored account ${document._id} breaks the rules of its fields`)
    return {
        id: accountIdFrom(document._id),
        email: email.value,
        username: username.value,
        passwordHash: passwordHashFrom(document.passwordHash),
        registeredAt: instantAt(document.registeredAt.getTime()),
    }
}

/** A class: it keeps a resource, the collection, and offers several operations on it (standard, «Stile»). */
export class MongoAccountRepository implements AccountRepository {
    readonly #accounts: Collection<AccountDocument>

    constructor(database: Db) {
        this.#accounts = database.collection<AccountDocument>(ACCOUNTS)
    }

    async saveNewAccount(account: Account): Promise<Result<void, AccountAlreadyExists>> {
        const insertion = await awaitAsResult(
            () => this.#accounts.insertOne(toDocument(account)),
            (cause) => cause,
        )
        if (insertion.ok) return succeed(undefined)
        const duplicatedField = duplicatedFieldOf(insertion.failure)
        if (duplicatedField === 'email') return fail(failures.emailAlreadyRegistered)
        if (duplicatedField === 'usernameKey') return fail(failures.usernameAlreadyTaken)
        throw insertion.failure
    }

    async findAccountByEmail(email: EmailAddress): Promise<Account | undefined> {
        const document = await this.#accounts.findOne({ email })
        return document === null ? undefined : toAccount(document)
    }

    async findAccountById(id: AccountId): Promise<Account | undefined> {
        const document = await this.#accounts.findOne({ _id: id })
        return document === null ? undefined : toAccount(document)
    }

    async saveChangedAccount(account: Account): Promise<void> {
        const replacement = await this.#accounts.replaceOne({ _id: account.id }, toDocument(account))
        if (replacement.matchedCount === 0) throw new Error(`the account ${account.id} to change does not exist`)
    }
}
