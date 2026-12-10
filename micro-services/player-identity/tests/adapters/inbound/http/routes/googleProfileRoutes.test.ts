import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createIdentityRoutes } from '../../../../../src/adapters/inbound/http/routes/createIdentityRoutes.ts'
import { cancelGoogleProfile, completeGoogleProfile, fetchPendingGoogleProfile } from '../../../../../src/application/use-cases/googleProfileUseCases.ts'
import { IDENTITY_PATHS } from '../../../../support/contractValues.ts'
import { expectedProblem } from '../../../../support/expectedProblems.ts'
import { VALID_REGISTRATION } from '../../../../support/testIdentities.ts'
import { createTestIdentityApp } from '../createTestIdentityApp.ts'

describe('the Google profile routes while no profile is ever pending', () => {
    const { app } = createTestIdentityApp(createIdentityRoutes({ fetchPendingGoogleProfile, cancelGoogleProfile, completeGoogleProfile }))

    it('given nobody waiting, when the pending profile is fetched, then the answer is no profile', async () => {
        const response = await request(app).get(IDENTITY_PATHS.pendingGoogleProfile)

        expect(response.status).toBe(200)
        expect(response.body).toEqual({ profile: null })
    })

    it('given nobody waiting, when the pending profile is cancelled, then nothing is pending any more', async () => {
        const response = await request(app).delete(IDENTITY_PATHS.pendingGoogleProfile)

        expect(response.status).toBe(204)
        expect(response.text).toBe('')
    })

    it('given nobody waiting, when a username is chosen, then the answer is session-expired', async () => {
        const response = await request(app)
            .post(IDENTITY_PATHS.pendingGoogleProfileCompletion)
            .send({ username: ` ${VALID_REGISTRATION.username} ` })

        expect(response.status).toBe(401)
        expect(response.body).toEqual(expectedProblem('session-expired'))
    })

    it('given a username that breaks its rules, when it is chosen, then the contract refuses it before the use case', async () => {
        const response = await request(app).post(IDENTITY_PATHS.pendingGoogleProfileCompletion).send({ username: 'a!' })

        expect(response.status).toBe(400)
        expect(response.body.fields).toEqual({ username: { rule: 'username-too-short', limits: { minimum: 3 } } })
    })
})
