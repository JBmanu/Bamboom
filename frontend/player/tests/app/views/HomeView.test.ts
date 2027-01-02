import { LANGUAGE_STORAGE_KEY, languages } from '@bamboom/common'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionStore } from '../../../src/player-identity'
import type { AuthService } from '../../../src/player-identity/api/services/authService.ts'
import { failures } from '../../../src/player-identity/errors/failures'
import { fail, succeed } from '../../../src/player-identity/errors/result'
import { LOGIN_PATH } from '../../../src/player-identity/routePaths'
import { findButtonByText } from '../../utils/accessPageQueries.ts'
import { createServiceWithPlayerSignedIn } from '../../utils/createServiceWithPlayerSignedIn.ts'
import { mountPlayer, signInAndOpen } from '../../utils/mountPlayer'

beforeEach(() => localStorage.removeItem(LANGUAGE_STORAGE_KEY))

/** The home as a person finds it after a reload, signed in on the server. */
async function openHomeSignedIn(authService?: AuthService) {
    const signedInService = authService ?? (await createServiceWithPlayerSignedIn())
    const mounted = await mountPlayer('/', { authService: signedInService })
    await vi.waitFor(() => expect(mounted.router.currentRoute.value.path).toBe('/'))
    return { ...mounted, authService: signedInService }
}

/** A signed-in service whose log-out never reaches the server. */
async function createServiceThatCannotSignOut(): Promise<AuthService> {
    const signedInService = await createServiceWithPlayerSignedIn()
    return { ...signedInService, logOut: async () => fail(failures.networkUnreachable) }
}

describe('HomeView', () => {
    it('welcomes a signed-in person', async () => {
        const { container, app } = await mountPlayer(LOGIN_PATH)

        await signInAndOpen(app, '/')

        await vi.waitFor(() => expect(container.querySelector('h1')?.textContent).toBe('Welcome to Bamboom'))
    })

    it('given a signed-in person, when they sign out, then the server closes the session and the login opens', async () => {
        const { container, router, authService } = await openHomeSignedIn()

        findButtonByText(container, 'Sign out').click()

        await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(LOGIN_PATH))
        expect(await authService.fetchCurrentPlayer()).toEqual(succeed(undefined))
    })

    it('given the server cannot be reached, when the person signs out, then the home stays with the reason and the session stays open', async () => {
        const { container, router, app } = await openHomeSignedIn(await createServiceThatCannotSignOut())

        findButtonByText(container, 'Sign out').click()

        await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('No connection'))
        expect(router.currentRoute.value.path).toBe('/')
        expect(useSessionStore(app.config.globalProperties.$pinia).isSignedIn).toBe(true)
    })

    it('speaks Italian on the sign-out button when Italian is the stored language', async () => {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, languages.it)
        const { container } = await openHomeSignedIn()

        expect(findButtonByText(container, 'Esci')).toBeDefined()
    })
})
