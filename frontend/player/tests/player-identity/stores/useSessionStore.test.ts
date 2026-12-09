import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore, sessionStatuses } from '../../../src/player-identity/stores/useSessionStore.ts'
import { clearSignedInHint, readSignedInHint } from '../../../src/player-identity/stores/signedInHint.ts'
import { ADA_PLAYER } from '../../utils/testAccounts.ts'

describe('useSessionStore', () => {
    beforeEach(() => {
        setActivePinia(createPinia()) // a fresh store for every test
        clearSignedInHint()
    })

    it('starts restoring, with nobody signed in yet', () => {
        const session = useSessionStore()

        expect(session.status).toBe(sessionStatuses.restoring)
        expect(session.player).toBeUndefined()
        expect(session.isSignedIn).toBe(false)
    })

    it('knows the player once a session has started', () => {
        const session = useSessionStore()
        session.startSession(ADA_PLAYER)

        expect(session.status).toBe(sessionStatuses.signedIn)
        expect(session.player).toEqual(ADA_PLAYER)
        expect(session.isSignedIn).toBe(true)
    })

    it('forgets the player once the session has ended', () => {
        const session = useSessionStore()
        session.startSession(ADA_PLAYER)
        session.endSession()

        expect(session.status).toBe(sessionStatuses.signedOut)
        expect(session.player).toBeUndefined()
        expect(session.isSignedIn).toBe(false)
    })

    it('remembers that the person was signed in when a session starts', () => {
        useSessionStore().startSession(ADA_PLAYER)

        expect(readSignedInHint()).toBe(true)
    })

    it('forgets it when the session ends', () => {
        const session = useSessionStore()
        session.startSession(ADA_PLAYER)

        session.endSession()

        expect(readSignedInHint()).toBe(false)
    })

    it('can leave the person signed out without forgetting it, when the server could not say', () => {
        const session = useSessionStore()
        session.startSession(ADA_PLAYER)

        session.leaveSignedOutKeepingHint()

        expect(session.status).toBe('signedOut')
        expect(session.player).toBeUndefined()
        expect(readSignedInHint()).toBe(true)
    })
})
