import { type Db, MongoClient } from 'mongodb'
import type { MongoMemoryServer } from 'mongodb-memory-server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
    ACCOUNTS,
    type AccountDocument,
    ATTEMPT_WINDOWS,
    PASSWORD_RESETS,
    prepareIdentityCollections,
    SESSIONS,
} from '../../../../src/adapters/outbound/mongodb/identityCollections.ts'
import { MongoAccountRepository } from '../../../../src/adapters/outbound/mongodb/mongoAccountRepository.ts'
import { MongoAttemptWindowRepository } from '../../../../src/adapters/outbound/mongodb/mongoAttemptWindowRepository.ts'
import { MongoPasswordResetRepository } from '../../../../src/adapters/outbound/mongodb/mongoPasswordResetRepository.ts'
import { MongoSessionRepository } from '../../../../src/adapters/outbound/mongodb/mongoSessionRepository.ts'
import { accountIdFrom, passwordHashFrom, registerAccount } from '../../../../src/domain/account/account.ts'
import { startPasswordReset } from '../../../../src/domain/password-reset/passwordReset.ts'
import { resetCodeHashFrom } from '../../../../src/domain/password-reset/resetCode.ts'
import { resetTokenHashFrom } from '../../../../src/domain/password-reset/resetToken.ts'
import { openSession } from '../../../../src/domain/session/session.ts'
import { sessionTokenHashFrom } from '../../../../src/domain/session/sessionToken.ts'
import { instantAt } from '../../../../src/domain/shared/time.ts'
import { validEmail, validUsername } from '../../../support/accountValues.ts'
import {
    describeAccountRepositoryContract,
    describeAttemptWindowRepositoryContract,
    describePasswordResetRepositoryContract,
    describeSessionRepositoryContract,
} from '../../../support/repositoryContracts.ts'
import { MONGOD_DOWNLOAD_TIMEOUT, startTestDatabase } from '../../../support/testDatabase.ts'

let testServer: MongoMemoryServer
let client: MongoClient
let databaseCount = 0

/** Each test gets an empty database of its own, with the indexes of the service. */
async function prepareEmptyDatabase(): Promise<Db> {
    databaseCount += 1
    const database = client.db(`repositories-${databaseCount}`)
    await prepareIdentityCollections(database)
    return database
}

beforeAll(async () => {
    testServer = await startTestDatabase()
    client = await MongoClient.connect(testServer.getUri())
}, MONGOD_DOWNLOAD_TIMEOUT)

afterAll(async () => {
    await client.close()
    await testServer.stop()
})

describeAccountRepositoryContract('MongoDB', async () => new MongoAccountRepository(await prepareEmptyDatabase()))
describeSessionRepositoryContract('MongoDB', async () => new MongoSessionRepository(await prepareEmptyDatabase()))
describeAttemptWindowRepositoryContract('MongoDB', async () => new MongoAttemptWindowRepository(await prepareEmptyDatabase()))
describePasswordResetRepositoryContract('MongoDB', async () => new MongoPasswordResetRepository(await prepareEmptyDatabase()))

describe('the collections of the service in MongoDB', () => {
    it('given the collections prepared, then emails and nickname keys are unique, and sessions and windows expire at their date', async () => {
        const database = await prepareEmptyDatabase()

        expect(await database.collection(ACCOUNTS).indexes()).toEqual(
            expect.arrayContaining([expect.objectContaining({ key: { email: 1 }, unique: true }), expect.objectContaining({ key: { usernameKey: 1 }, unique: true })]),
        )
        expect(await database.collection(SESSIONS).indexes()).toEqual(expect.arrayContaining([expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 })]))
        expect(await database.collection(ATTEMPT_WINDOWS).indexes()).toEqual(expect.arrayContaining([expect.objectContaining({ key: { endsAt: 1 }, expireAfterSeconds: 0 })]))
    })

    it('given the collections prepared, then sessions are found by account, and resets by a unique token hash until they are no longer kept', async () => {
        const database = await prepareEmptyDatabase()

        expect(await database.collection(SESSIONS).indexes()).toEqual(expect.arrayContaining([expect.objectContaining({ key: { accountId: 1 } })]))
        expect(await database.collection(PASSWORD_RESETS).indexes()).toEqual(
            expect.arrayContaining([expect.objectContaining({ key: { tokenHash: 1 }, unique: true }), expect.objectContaining({ key: { keptUntil: 1 }, expireAfterSeconds: 0 })]),
        )
    })

    it('given a reset of an email nobody uses, then its document has no account field at all, and real dates', async () => {
        const database = await prepareEmptyDatabase()
        const reset = startPasswordReset({
            email: validEmail('nobody@example.com'),
            accountId: undefined,
            tokenHash: resetTokenHashFrom('token-hash'),
            codeHash: resetCodeHashFrom('code-hash'),
            now: instantAt(1_000),
        })

        await new MongoPasswordResetRepository(database).savePasswordReset(reset)

        expect(await database.collection(PASSWORD_RESETS).find().toArray()).toEqual([
            {
                _id: 'nobody@example.com',
                phase: 'requested',
                tokenHash: 'token-hash',
                codeHash: 'code-hash',
                requestedAt: new Date(1_000),
                codeExpiresAt: new Date(reset.codeExpiresAt),
                wrongCodeCount: 0,
                keptUntil: new Date(reset.keptUntil),
            },
        ])
    })

    it('given the collections prepared twice, as at every start, then nothing fails', async () => {
        const database = await prepareEmptyDatabase()

        await expect(prepareIdentityCollections(database)).resolves.toBeUndefined()
    })

    it('given a saved account, then its document keeps the nickname as typed, its key in lower case and real dates', async () => {
        const database = await prepareEmptyDatabase()
        const account = registerAccount({
            id: accountIdFrom('account-of-ada'),
            email: validEmail('ada@example.com'),
            username: validUsername('Ada_99'),
            passwordHash: passwordHashFrom('hash-of-ada'),
            now: instantAt(1_000),
        })

        await new MongoAccountRepository(database).saveNewAccount(account)

        expect(await database.collection<AccountDocument>(ACCOUNTS).findOne({ _id: 'account-of-ada' })).toEqual({
            _id: 'account-of-ada',
            email: 'ada@example.com',
            username: 'Ada_99',
            usernameKey: 'ada_99',
            passwordHash: 'hash-of-ada',
            registeredAt: new Date(1_000),
        })
    })

    it('given a saved session, then its document holds the hash of the token, the account and the end, nothing else', async () => {
        const database = await prepareEmptyDatabase()
        const session = openSession({ tokenHash: sessionTokenHashFrom('hash-of-the-token'), accountId: accountIdFrom('account-of-ada'), now: instantAt(1_000) })

        await new MongoSessionRepository(database).saveSession(session)

        expect(await database.collection(SESSIONS).find().toArray()).toEqual([{ _id: 'hash-of-the-token', accountId: 'account-of-ada', expiresAt: new Date(session.expiresAt) }])
    })
})
