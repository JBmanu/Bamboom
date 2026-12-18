import { Router } from 'express'
import type { CancelGoogleProfile, CompleteGoogleProfile, FetchPendingGoogleProfile } from '../../../../application/ports/inbound/googleProfileUseCases.ts'
import { sendProblem } from '../problems/sendProblem.ts'
import { type AccountRouteDependencies, createAccountRoutes } from './accountRoutes.ts'
import { createPasswordResetRoutes, type PasswordResetRouteDependencies } from './passwordResetRoutes.ts'

export type IdentityRouteDependencies = AccountRouteDependencies &
    PasswordResetRouteDependencies &
    Readonly<{
        fetchPendingGoogleProfile: FetchPendingGoogleProfile
        cancelGoogleProfile: CancelGoogleProfile
        completeGoogleProfile: CompleteGoogleProfile
    }>

/** The operations of the contract, each turning its request into a use case and its outcome into the answer. */
export function createIdentityRoutes(useCases: IdentityRouteDependencies): Router {
    const identityRoutes = Router()
    identityRoutes.use(createAccountRoutes(useCases))
    identityRoutes.use(createPasswordResetRoutes(useCases))
    identityRoutes.get('/google/pending-profile', async (_request, response) => {
        response.json({ profile: (await useCases.fetchPendingGoogleProfile()) ?? null })
    })
    identityRoutes.delete('/google/pending-profile', async (_request, response) => {
        await useCases.cancelGoogleProfile()
        response.status(204).end()
    })
    identityRoutes.post('/google/pending-profile/completion', async (request, response) => {
        const outcome = await useCases.completeGoogleProfile({ username: request.body.username })
        if (!outcome.ok) sendProblem(response, 'session-expired')
    })
    return identityRoutes
}
