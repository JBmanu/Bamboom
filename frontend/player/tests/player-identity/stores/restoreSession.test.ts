import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { failures } from '../../../src/player-identity/errors/failures.ts'
import { restoreSession } from '../../../src/player-identity/stores/restoreSession.ts'
import { createFakeAuthService } from '../../../src/player-identity/api/services/fakeAuthService.ts'
import { sessionStatuses, useSessionStore } from '../../../src/player-identity/stores/useSessionStore.ts'
import { clearSignedInHint, readSignedInHint, saveSignedInHint } from '../../../src/player-identity/stores/signedInHint.ts'
import { ADA, ADA_CREDENTIALS, ADA_PLAYER } from '../../utils/testAccounts.ts'

describe('restoreSession', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        clearSignedInHint()
    })

    it('starts the session of the player the server says is signed in', async () => {
        const authService = createFakeAuthService({ accounts: [ADA] })
        await authService.logIn(ADA_CREDENTIALS)
        const session = useSessionStore()

        await restoreSession(authService, session)

        expect(session.status).toBe(sessionStatuses.signedIn)
        expect(session.player).toEqual(ADA_PLAYER)
    })

    it('ends up signed out when the server says nobody is signed in', async () => {
        const session = useSessionStore()

        await restoreSession(createFakeAuthService({ accounts: [ADA] }), session)

        expect(session.status).toBe(sessionStatuses.signedOut)
        expect(session.player).toBeUndefined()
    })

    it.each(['networkUnreachable', 'requestTimeout', 'serverFailure', 'unexpectedResponse'] as const)(
        'ends up signed out, without rejecting, when the server fails with %s',
        async (code) => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            authService.failNextCall(failures[code])
            const session = useSessionStore()

            await expect(restoreSession(authService, session)).resolves.toBeUndefined()

            expect(session.status).toBe(sessionStatuses.signedOut)
        }
    )

    it('keeps restoring until the server has answered', async () => {
        const session = useSessionStore()

        const restoration = restoreSession(createFakeAuthService(), session)
        expect(session.status).toBe(sessionStatuses.restoring)

        await restoration
        expect(session.status).toBe(sessionStatuses.signedOut)
    })

    it('forgets the hint when the server says nobody is signed in', async () => {
        saveSignedInHint()
        const session = useSessionStore()

        await restoreSession(createFakeAuthService({ accounts: [ADA] }), session)

        expect(readSignedInHint()).toBe(false)
    })

    it('keeps the hint when the server could not be reached', async () => {
        saveSignedInHint()
        const authService = createFakeAuthService({ accounts: [ADA] })
        authService.failNextCall(failures['networkUnreachable'])
        const session = useSessionStore()

        await restoreSession(authService, session)

        expect(session.status).toBe('signedOut')
        expect(readSignedInHint()).toBe(true)
    })
})
