import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { durationOfMinutes } from '../../../../../src/domain/shared/time.ts'
import { type ContractNode, contractDocument as contract } from '../../../../support/contractValues.ts'
import { expectedProblem } from '../../../../support/expectedProblems.ts'
import { ADA } from '../../../../support/testIdentities.ts'
import { MINUTE, SECOND } from '../../../../support/timeUnits.ts'
import { createTestIdentityApp, PROBE_PATH } from '../createTestIdentityApp.ts'

const TWO_REQUESTS_EVERY_FIFTEEN_MINUTES = { limit: 2, windowLength: durationOfMinutes(15) }
const FIFTEEN_MINUTES_IN_SECONDS = (15 * MINUTE) / SECOND

function createAppWithTwoRequestsPerIp() {
    return createTestIdentityApp(undefined, { requestsPerIp: TWO_REQUESTS_EVERY_FIFTEEN_MINUTES }).app
}

describe('the requests of one ip', () => {
    it('given an ip that used its requests, when it sends one more, then the answer is too-many-attempts with the wait of the window', async () => {
        const app = createAppWithTwoRequestsPerIp()
        await request(app).get(PROBE_PATH)
        await request(app).get(PROBE_PATH)

        const response = await request(app).get(PROBE_PATH)

        expect(response.status).toBe(429)
        expect(response.body).toEqual(expectedProblem('too-many-attempts'))
        expect(response.headers['retry-after']).toBe(String(FIFTEEN_MINUTES_IN_SECONDS))
    })

    it('given an ip that used its requests on other routes, when it calls a new one, then it is refused too', async () => {
        const app = createAppWithTwoRequestsPerIp()
        await request(app).get(PROBE_PATH)
        await request(app).delete(PROBE_PATH)

        const response = await request(app).post(PROBE_PATH).send({ email: ADA.email })

        expect(response.status).toBe(429)
    })

    it('given an ip that used its requests, when it sends a cross-site request with a broken body, then the limit answers first', async () => {
        const app = createAppWithTwoRequestsPerIp()
        await request(app).get(PROBE_PATH)
        await request(app).get(PROBE_PATH)

        const response = await request(app).post(PROBE_PATH).set('Sec-Fetch-Site', 'cross-site').set('Content-Type', 'application/json').send('{"email":')

        expect(response.body.code).toBe('too-many-attempts')
    })

    it('given an ip under its limit, when it sends its last allowed request, then it is answered', async () => {
        const app = createAppWithTwoRequestsPerIp()
        await request(app).get(PROBE_PATH)

        expect((await request(app).get(PROBE_PATH)).status).toBe(200)
    })
})

/** What nginx writes (the client) and the gateway adds (nginx) before the request reaches the service. */
const throughTheProxies = (clientAddress: string) => `${clientAddress}, ${NGINX_ADDRESS}`
const NGINX_ADDRESS = '172.18.0.5'
const FIRST_CLIENT = '203.0.113.7'
const SECOND_CLIENT = '198.51.100.24'

describe('the ip behind the trusted proxies', () => {
    it('given two clients behind the same proxies, when one uses its requests, then the other is still answered', async () => {
        const app = createAppWithTwoRequestsPerIp()
        await request(app).get(PROBE_PATH).set('X-Forwarded-For', throughTheProxies(FIRST_CLIENT))
        await request(app).get(PROBE_PATH).set('X-Forwarded-For', throughTheProxies(FIRST_CLIENT))

        const response = await request(app).get(PROBE_PATH).set('X-Forwarded-For', throughTheProxies(SECOND_CLIENT))

        expect(response.status).toBe(200)
    })

    it('given a client that writes a new address of its own on the left each time, when it sends one more, then it is still counted as itself', async () => {
        const app = createAppWithTwoRequestsPerIp()
        await request(app)
            .get(PROBE_PATH)
            .set('X-Forwarded-For', `10.0.0.1, ${throughTheProxies(FIRST_CLIENT)}`)
        await request(app)
            .get(PROBE_PATH)
            .set('X-Forwarded-For', `10.0.0.2, ${throughTheProxies(FIRST_CLIENT)}`)

        const response = await request(app)
            .get(PROBE_PATH)
            .set('X-Forwarded-For', `10.0.0.3, ${throughTheProxies(FIRST_CLIENT)}`)

        expect(response.status).toBe(429)
    })
})

describe('the limit against the contract', () => {
    const operations = Object.entries(contract.paths as ContractNode).flatMap(([path, methods]) =>
        Object.entries(methods as ContractNode).map(([method, operation]) => [`${method} ${path}`, operation as ContractNode] as const),
    )

    it.each(operations)('given %s, when one ip sends too many requests, then the contract allows its too-many-attempts answer', (_operation, operation) => {
        expect((operation.responses as ContractNode)['429']).toEqual({ $ref: '#/components/responses/TooManyAttempts' })
    })
})
