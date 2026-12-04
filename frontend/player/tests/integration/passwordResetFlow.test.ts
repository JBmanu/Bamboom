import { beforeAll, describe, expect, it, vi } from 'vitest'
import { HOME_PATH } from '../../src/app/router/appRoutes'
import { createFakeAuthService } from '../../src/player-identity'
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, NEW_PASSWORD_PATH } from '../../src/player-identity/routePaths'
import { resetFlowSteps, useResetFlowStore } from '../../src/player-identity/stores/useResetFlowStore'
import { findButtonByText, findFieldByLabel, findLinkByText, submitForm, titleOf, typeInto } from '../utils/accessPageQueries'
import { installDialogStub } from '../utils/installDialogStub'
import { mountPlayer } from '../utils/mountPlayer'
import { waitForPageLoad } from '../utils/waitForPageLoad'
import { ADA, NEW_PASSWORD, RESET_CODE } from '../utils/testAccounts.ts'

vi.mock('../../src/player-identity/schemas/assessPasswordStrength.ts', () => ({
    assessPasswordStrength: vi.fn().mockResolvedValue(0),
    preloadPasswordStrength: vi.fn()
}))

beforeAll(installDialogStub)

/** What the player does from the login until the code is confirmed: the same steps for every test of the flow. */
async function reachNewPasswordPage() {
    const authService = createFakeAuthService({ accounts: [ADA], resetCode: RESET_CODE })
    const { container, app, router } = await mountPlayer(LOGIN_PATH, { authService })

    findLinkByText(container, 'Forgot your password?')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(FORGOT_PASSWORD_PATH))
    await vi.waitFor(() => expect(titleOf(container)).toBe('Boom! Password exploded?'))

    await typeInto(findFieldByLabel(container, 'Email'), ADA.email)
    await submitForm(container)
    await vi.waitFor(() => expect(titleOf(container)).toBe('Check your email'))
    expect(router.currentRoute.value.path).toBe(FORGOT_PASSWORD_PATH)
    await vi.waitFor(() => findFieldByLabel(container, 'Code'))

    await typeInto(findFieldByLabel(container, 'Code'), RESET_CODE)
    await submitForm(container)
    await waitForPageLoad(() => expect(router.currentRoute.value.path).toBe(NEW_PASSWORD_PATH))
    await vi.waitFor(() => expect(titleOf(container)).toBe('New password?'))

    return { container, app, router }
}

async function logIn(container: HTMLElement, password: string) {
    await typeInto(findFieldByLabel(container, 'Email'), ADA.email)
    await typeInto(findFieldByLabel(container, 'Password'), password)
    await submitForm(container)
}

describe('the password reset, from the login to the new login', () => {
    it('given a registered player, when they ask for a code and confirm it, then they reach the page to choose a new password', async () => {
        const { app } = await reachNewPasswordPage()

        expect(useResetFlowStore(app.config.globalProperties.$pinia).step).toBe(resetFlowSteps.codeConfirmed)
    })

    it('given a confirmed code, when the player saves a new password, then the old one stops working and the new one logs them in', async () => {
        const { container, router } = await reachNewPasswordPage()

        await typeInto(findFieldByLabel(container, 'New password'), NEW_PASSWORD)
        await submitForm(container)
        await vi.waitFor(() => expect(findButtonByText(container, 'Go to login')).toBeDefined())
        findButtonByText(container, 'Go to login').click()
        await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(LOGIN_PATH))
        await vi.waitFor(() => expect(titleOf(container)).toBe('Welcome back!'))

        await logIn(container, ADA.password)
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('Email or password is incorrect.')

        await logIn(container, NEW_PASSWORD)
        await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(HOME_PATH))
    })
})
