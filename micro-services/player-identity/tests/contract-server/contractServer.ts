import { createServer, type IncomingMessage, type RequestListener } from 'node:http'
import type { AddressInfo } from 'node:net'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { pino } from 'pino'
import request from 'supertest'
import { connectToDatabase } from '../../src/adapters/outbound/mongodb/connectToDatabase.ts'
import { randomSecretGenerator } from '../../src/adapters/outbound/system/systemAdapters.ts'
import type { Mailer } from '../../src/application/ports/outbound/mailer.ts'
import type { SecretGenerator } from '../../src/application/ports/outbound/technicalPorts.ts'
import { composeIdentityService } from '../../src/composeIdentityService.ts'
import { readResetCode } from '../../src/domain/password-reset/resetCode.ts'
import { durationOfMinutes } from '../../src/domain/shared/time.ts'

/** The state every case of the contract starts from: one account, and the code the next reset will mail. */
type ContractFixtures = Readonly<{
    account: Readonly<{ username: string; email: string; password: string }>
    resetCode: string
}>

/** Outside `/api/identity`: the contract of the service never sees it, and the image never holds it (only `src/` is built). */
const CONTRACT_FIXTURES_PATH = '/contract-fixtures'

/** Far above what the cases send from one address: the limits per IP have their own tests in the service. */
const GENEROUS_LIMIT = { limit: 100_000, windowLength: durationOfMinutes(15) }

/** The mails go nowhere: the cases read the code from the fixtures, as a person reads it in the mail. */
const silentMailer: Mailer = { sendResetCode: async () => {} }

/** Random tokens like the service, and always the code of the fixtures. */
function generatorWithResetCode(resetCode: string): SecretGenerator {
    const code = readResetCode(resetCode)
    if (!code.ok) throw new Error(`the reset code of the fixtures has not the shape of a code: ${resetCode}`)
    return { ...randomSecretGenerator, generateResetCode: () => code.value }
}

async function readJsonBody(message: IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = []
    for await (const chunk of message) chunks.push(chunk as Buffer)
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** `npm run contract-server`: the player runs its contract suite against it (`npm run test:identity-contract` at the root). */
const DEFAULT_PORT = 3200

/**
 * The real service, wired as `main.ts` wires it, on a `mongod` of mongodb-memory-server, for the contract suite of the
 * player. `POST /contract-fixtures` empties the database and mounts a new app, so every case starts alone and with
 * fresh limits per IP; everything else goes to the app as it would in production.
 */
async function startContractServer(port: number) {
    const mongod = await MongoMemoryServer.create()
    const connection = await connectToDatabase({ uri: mongod.getUri(), name: 'identity-contract' })
    if (!connection.ok) throw new Error('the contract server cannot reach its mongod', { cause: connection.failure.cause })
    const { database } = connection.value
    const logger = pino({ level: 'silent' })
    let currentApp: RequestListener | undefined

    async function startOver(fixtures: ContractFixtures) {
        await database.dropDatabase()
        const { publicApp } = await composeIdentityService({
            database,
            logger,
            publicOrigin: `http://127.0.0.1:${port}`,
            resetCodeSecret: 'a-secret-of-the-contract-server-only-32',
            trustedProxyHops: 0,
            mailer: silentMailer,
            secretGenerator: generatorWithResetCode(fixtures.resetCode),
            ipLimits: { failedLogIns: GENEROUS_LIMIT, registrations: GENEROUS_LIMIT },
            requestsPerIp: GENEROUS_LIMIT,
            checksResponsesAgainstContract: true,
        })
        // Through the public route, like a person: the account is stored exactly as the service stores one.
        const registration = await request(publicApp).post('/api/identity/accounts').send(fixtures.account)
        if (registration.status !== 201) throw new Error(`the account of the fixtures was refused with ${registration.status}`)
        currentApp = publicApp
    }

    const server = createServer((incoming, outgoing) => {
        if (incoming.method === 'GET' && incoming.url === '/health') {
            outgoing.writeHead(200).end()
            return
        }
        if (incoming.method === 'POST' && incoming.url === CONTRACT_FIXTURES_PATH) {
            readJsonBody(incoming)
                .then((fixtures) => startOver(fixtures as ContractFixtures))
                .then(() => outgoing.writeHead(204).end())
                .catch((error: unknown) => outgoing.writeHead(500).end(String(error)))
            return
        }
        if (currentApp === undefined) {
            outgoing.writeHead(503).end(`no fixtures yet: POST ${CONTRACT_FIXTURES_PATH} first`)
            return
        }
        currentApp(incoming, outgoing)
    })
    try {
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject)
            server.listen(port, '127.0.0.1', resolve)
        })
    } catch (error) {
        await connection.value.disconnect()
        await mongod.stop()
        // A port already taken is almost always a contract server left running: say so instead of a bare EADDRINUSE.
        const portIsTaken = (error as NodeJS.ErrnoException).code === 'EADDRINUSE'
        throw portIsTaken ? new Error(`port ${port} is taken: stop the contract server still running, or choose another CONTRACT_SERVER_PORT`) : error
    }

    return {
        url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        async stop() {
            await new Promise<void>((resolve) => server.close(() => resolve()))
            await connection.value.disconnect()
            await mongod.stop()
        },
    }
}

const contractServer = await startContractServer(Number(process.env.CONTRACT_SERVER_PORT ?? DEFAULT_PORT))
console.log(`player-identity contract server on ${contractServer.url}`)

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => void contractServer.stop())
