import { Router } from 'express'
import { pino } from 'pino'
import { createIdentityApp } from '../../../../src/adapters/inbound/http/createIdentityApp.ts'
import type { ProblemCode } from '../../../../src/adapters/inbound/http/problems/problemCatalog.ts'
import { sendProblem } from '../../../../src/adapters/inbound/http/problems/sendProblem.ts'

export const PUBLIC_ORIGIN = 'https://bamboom.test'
export const SECRET_IN_AN_ERROR = 'mongodb://admin:database-password@cluster'

/** Routes that only exist in the tests, to reach every path of the app around them; the last two answer operations of the contract. */
function createProbeRoutes() {
    const probeRoutes = Router()
    probeRoutes.get('/probe', (_request, response) => {
        response.json({ answeredBy: 'probe' })
    })
    probeRoutes.post('/probe', (request, response) => {
        response.cookie('__Host-session', 'session-token-from-the-server', { secure: true, httpOnly: true })
        response.json({ receivedBody: request.body })
    })
    probeRoutes.delete('/probe', (_request, response) => {
        response.status(204).end()
    })
    probeRoutes.get('/probe/thrown-error', () => {
        throw new Error(SECRET_IN_AN_ERROR)
    })
    probeRoutes.get('/probe/rejected-promise', async () => {
        throw new Error(SECRET_IN_AN_ERROR)
    })
    probeRoutes.get('/probe/problems/:code', (request, response) => {
        sendProblem(response, request.params.code as ProblemCode)
    })
    probeRoutes.post('/accounts', (request, response) => {
        response.status(201).json({ username: request.body.username, email: request.body.email })
    })
    probeRoutes.get('/google/pending-profile', (_request, response) => {
        response.json({ profile: 'an answer the contract does not allow' })
    })
    return probeRoutes
}

/** The real app, around the probe routes unless others are given, with its log lines kept in memory. */
export function createTestIdentityApp(identityRoutes: Router = createProbeRoutes()) {
    const logLines: string[] = []
    const logger = pino({}, { write: (line: string) => logLines.push(line) })
    const app = createIdentityApp({
        logger,
        publicOrigin: PUBLIC_ORIGIN,
        identityRoutes,
        checksResponsesAgainstContract: true,
    })
    return { app, logLines }
}
