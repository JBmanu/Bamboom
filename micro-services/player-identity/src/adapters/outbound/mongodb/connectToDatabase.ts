import { type Db, MongoClient } from 'mongodb'
import { awaitAsResult, runAsResult } from '../../../domain/shared/errors/exceptionBoundary.ts'
import type { Result } from '../../../domain/shared/errors/result.ts'

export type DatabaseConnection = Readonly<{ database: Db; disconnect: () => Promise<void> }>

/** The cause goes to the logs of the caller; the service does not start. */
export type DatabaseUnreachable = Readonly<{ cause: unknown }>

export type DatabaseSettings = Readonly<{
    uri: string
    name: string
    /** How long to look for a server before giving up: short in the tests, the driver default (30 s) is too long at start-up. */
    millisecondsToFindServer?: number
}>

const describeUnreachable = (cause: unknown): DatabaseUnreachable => ({ cause })

/** Connects and asks the server to answer once, so the service never starts on a database it cannot reach. */
export async function connectToDatabase({ uri, name, millisecondsToFindServer = 10_000 }: DatabaseSettings): Promise<Result<DatabaseConnection, DatabaseUnreachable>> {
    const client = runAsResult(() => new MongoClient(uri, { appName: 'player-identity', serverSelectionTimeoutMS: millisecondsToFindServer }), describeUnreachable)
    if (!client.ok) return client
    const connection = await awaitAsResult(async () => {
        const database = client.value.db(name)
        await database.command({ ping: 1 })
        return { database, disconnect: () => client.value.close() }
    }, describeUnreachable)
    if (!connection.ok) await client.value.close()
    return connection
}
