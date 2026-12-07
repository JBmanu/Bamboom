import { LANGUAGE_STORAGE_KEY, languages } from '@bamboom/common'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, REGISTER_PATH } from '../../../src/player-identity/routePaths'
import { mountPlayer } from '../../utils/mountPlayer'
import { createFakeAuthService, useSessionStore } from '../../../src/player-identity'
import { HOME_PATH } from '../../../src/app/router/appRoutes'
import { failures } from '../../../src/player-identity/errors/failures.ts'
import { ADA, ADA_CREDENTIALS, ADA_PLAYER, UNKNOWN_EMAIL, WRONG_PASSWORD } from '../../utils/testAccounts.ts'
import {
    findFieldByLabel,
    findLinkByText,
    findSubmitButton,
    readFieldError,
    submitForm,
    subtitleOf,
    titleOf,
    typeInto
} from '../../utils/accessPageQueries.ts'

/** Fills the form as a person would and sends it. */
async function logInThroughTheForm(container: HTMLElement, email: string, password: string) {
    const emailField = findFieldByLabel(container, 'Email')
    const passwordField = findFieldByLabel(container, 'Password')
    await typeInto(emailField, email)
    await typeInto(passwordField, password)
    await submitForm(container)
}

beforeEach(() => localStorage.removeItem(LANGUAGE_STORAGE_KEY))
afterEach(() => vi.restoreAllMocks())

describe('LoginView', () => {
    describe('base view', () => {
        it.each([
            ['English', languages.en, 'Welcome back!', 'Ready to make the match explode?'],
            ['Italian', languages.it, 'Bentornato!', 'Pronto a far esplodere la partita?']
        ])('shows its title and subtitle in %s, inside the layout of the access pages', async (_languageName, language, title, subtitle) => {
            localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
            const { container } = await mountPlayer(LOGIN_PATH)

            expect(titleOf(container)).toBe(title)
            expect(subtitleOf(container)).toBe(subtitle)
        })

        it('lets the browser fill in the saved credentials', async () => {
            const { container } = await mountPlayer(LOGIN_PATH)
            const email = findFieldByLabel(container, 'Email')
            const password = findFieldByLabel(container, 'Password')

            expect(email.autocomplete).toBe('email')
            expect(password.autocomplete).toBe('current-password')
        })

        it('shows no message while the person types, before the first submit', async () => {
            const { container } = await mountPlayer(LOGIN_PATH)
            const email = findFieldByLabel(container, 'Email')
            await typeInto(email, 'ada')

            expect(readFieldError(email)).toBe(undefined)
        })

        it('asks for both fields on an empty submit, without calling the server', async () => {
            const authService = createFakeAuthService()
            const logIn = vi.spyOn(authService, 'logIn')
            const { container } = await mountPlayer(LOGIN_PATH, { authService })

            await submitForm(container)

            expect(readFieldError(findFieldByLabel(container, 'Email'))).toBe('This field is required.')
            expect(readFieldError(findFieldByLabel(container, 'Password'))).toBe('This field is required.')
            expect(logIn).not.toHaveBeenCalled()
        })

        it('rejects an invalid email, and clears the message as soon as it is fixed', async () => {
            const { container } = await mountPlayer(LOGIN_PATH)
            const email = findFieldByLabel(container, 'Email')

            await typeInto(email, ADA.username)
            await submitForm(container)
            expect(readFieldError(email)).toBe('Enter a valid email address.')

            await typeInto(email, ADA.email)
            expect(readFieldError(email)).toBeUndefined() // read again: the page changed, an old variable would not
        })

        it('offers a way to the register page', async () => {
            const { container } = await mountPlayer(LOGIN_PATH)
            const link = findLinkByText(container, 'Create an account')

            expect(link?.getAttribute('href')).toBe(REGISTER_PATH)
            expect(container.textContent).toContain('New to Bamboom?')
        })

        it('offers a way to the forgot password page', async () => {
            const { container } = await mountPlayer(LOGIN_PATH)
            const link = findLinkByText(container, 'Forgot your password?')

            expect(link?.getAttribute('href')).toBe(FORGOT_PASSWORD_PATH)
        })
    })

    describe('successful log-in', () => {
        it('opens the home', async () => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            const { container, router } = await mountPlayer(LOGIN_PATH, { authService })
            await logInThroughTheForm(container, ADA.email, ADA.password)

            await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(HOME_PATH))
        })

        it('starts the session with the player the server answered', async () => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            const { container, app } = await mountPlayer(LOGIN_PATH, { authService })
            await logInThroughTheForm(container, ADA.email, ADA.password)
            const session = useSessionStore(app.config.globalProperties.$pinia)

            expect(session.player).toEqual(ADA_PLAYER)
            expect(session.isSignedIn).toBe(true)
        })

        it('sends the email without the spaces around it', async () => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            const logIn = vi.spyOn(authService, 'logIn')
            const { container } = await mountPlayer(LOGIN_PATH, { authService })
            await logInThroughTheForm(container, '  ada@example.com ', ADA.password)

            expect(logIn).toHaveBeenCalledWith(ADA_CREDENTIALS)
        })
    })

    describe('refused log-in', () => {
        /** The text of the error banner: `role="alert"` is what a screen reader announces. */
        const readErrorBanner = (container: HTMLElement) => container.querySelector('[role="alert"]')?.textContent?.trim()

        it.each([
            ['a wrong password', ADA.email, WRONG_PASSWORD],
            ['an unknown email', UNKNOWN_EMAIL, ADA.password]
        ])('gives the same answer for %s', async (_case, email, password) => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            const { container } = await mountPlayer(LOGIN_PATH, { authService })
            await logInThroughTheForm(container, email, password)

            expect(readErrorBanner(container)).toBe('Email or password is incorrect.')
        })

        it('keeps the email, empties the password and moves the focus there', async () => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            const { container } = await mountPlayer(LOGIN_PATH, { authService })
            await logInThroughTheForm(container, ADA.email, WRONG_PASSWORD)
            const emailField = findFieldByLabel(container, 'Email')
            const passwordField = findFieldByLabel(container, 'Password')

            expect(emailField.value).toBe(ADA.email)
            expect(passwordField.value).toBe('')
            expect(document.activeElement).toBe(passwordField)
            expect(readFieldError(passwordField)).toBeUndefined()
        })

        it('says when there were too many attempts', async () => {
            const authService = createFakeAuthService({ accounts: [ADA], maxFailedLogIns: 1 })
            const { container } = await mountPlayer(LOGIN_PATH, { authService })
            await logInThroughTheForm(container, ADA.email, WRONG_PASSWORD)
            await logInThroughTheForm(container, ADA.email, ADA.password)

            await vi.waitFor(() => expect(readErrorBanner(container)).toBe('Too many attempts for this email.'))
            expect(container.textContent).toContain('You can try again in 15:00.')
        })

        it('says when the server cannot be reached, keeps what was typed, and lets the person try again', async () => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            const { container, router } = await mountPlayer(LOGIN_PATH, { authService })
            authService.failNextCall(failures.networkUnreachable)
            await logInThroughTheForm(container, ADA.email, ADA.password)

            expect(readErrorBanner(container)).toBe('No connection. Check your network and try again.')
            expect(findFieldByLabel(container, 'Password').value).toBe(ADA.password)

            await logInThroughTheForm(container, ADA.email, ADA.password)
            await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(HOME_PATH))
        })

        it('shows only the answer to the last attempt', async () => {
            const authService = createFakeAuthService({ accounts: [ADA] })
            const { container } = await mountPlayer(LOGIN_PATH, { authService })
            authService.failNextCall(failures.networkUnreachable)
            await logInThroughTheForm(container, ADA.email, ADA.password)
            await logInThroughTheForm(container, ADA.email, WRONG_PASSWORD)

            await vi.waitFor(() => expect(readErrorBanner(container)).toBe('Email or password is incorrect.'))
            expect(container.querySelectorAll('[role="alert"]').length).toBe(1)
        })
    })

    describe('while waiting for the server', () => {
        const SLOW_ANSWER_MS = 50

        it('shows the button busy until the answer arrives', async () => {
            const authService = createFakeAuthService({ accounts: [ADA], latencyMs: SLOW_ANSWER_MS })
            const { container } = await mountPlayer(LOGIN_PATH, { authService })
            const submitButton = findSubmitButton(container)
            await logInThroughTheForm(container, ADA.email, WRONG_PASSWORD)

            expect(submitButton.getAttribute('aria-busy')).toBe('true')
            await vi.waitFor(() => expect(submitButton.getAttribute('aria-busy')).toBeNull())
        })

        it('sends one request however many times the form is submitted while waiting', async () => {
            const authService = createFakeAuthService({ accounts: [ADA], latencyMs: SLOW_ANSWER_MS })
            const logIn = vi.spyOn(authService, 'logIn')
            const { container, router } = await mountPlayer(LOGIN_PATH, { authService })
            await logInThroughTheForm(container, ADA.email, ADA.password)
            await submitForm(container)
            await submitForm(container)

            await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(HOME_PATH))
            expect(logIn).toHaveBeenCalledTimes(1)
        })
    })
})
