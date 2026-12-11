import type { MongoMemoryServer } from 'mongodb-memory-server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { connectToDatabase } from '../../../../src/adapters/outbound/mongodb/connectToDatabase.ts'
import { MONGOD_DOWNLOAD_TIMEOUT, startTestDatabase, TEST_DATABASE_NAME, UNREACHABLE_DATABASE_URI } from '../../../support/testDatabase.ts'

describe('connectToDatabase with a running server', () => {
    let server: MongoMemoryServer

    beforeAll(async () => {
        server = await startTestDatabase()
    }, MONGOD_DOWNLOAD_TIMEOUT)

    afterAll(async () => {
        await server.stop()
    })

    it('given a server that answers, when the service connects, then it gets the database it asked for', async () => {
        const connection = await connectToDatabase({ uri: server.getUri(), name: TEST_DATABASE_NAME })

        expect(connection.ok && connection.value.database.databaseName).toBe(TEST_DATABASE_NAME)
        if (connection.ok) await connection.value.disconnect()
    })

    it('given an open connection, when it is closed, then the database no longer answers', async () => {
        const connection = await connectToDatabase({ uri: server.getUri(), name: TEST_DATABASE_NAME })
        if (!connection.ok) throw new Error('the server should answer')
        await connection.value.disconnect()

        await expect(connection.value.database.command({ ping: 1 })).rejects.toThrow()
    })
})

describe('connectToDatabase without a server', () => {
    it('given nobody listening at the address, when the service connects, then the database is unreachable', async () => {
        const connection = await connectToDatabase({ uri: UNREACHABLE_DATABASE_URI, name: TEST_DATABASE_NAME, millisecondsToFindServer: 200 })

        expect(connection.ok).toBe(false)
        expect(connection.ok ? undefined : connection.failure.cause).toBeInstanceOf(Error)
    })

    it('given an address the driver cannot parse, when the service connects, then the database is unreachable instead of a crash', async () => {
        const connection = await connectToDatabase({ uri: 'mongodb://user:@:not-a-port', name: TEST_DATABASE_NAME })

        expect(connection.ok).toBe(false)
    })
})
