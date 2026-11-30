import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { LOGIN_PATH, REGISTER_PATH } from '../src/player-identity/routePaths.ts'
import { openLanguageMenu, submitIncompleteRegistration, submitWrongPassword } from './utils/accessPageSteps.ts'
import { showPasswordUpdatedPopUp, showResetCodeStep } from './utils/passwordResetScreens.ts'

const WCAG_A_AND_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const THEMES = ['light', 'dark'] as const

async function showLoginErrorBanner(page: Page): Promise<void> {
    await page.goto(LOGIN_PATH)
    await submitWrongPassword(page)
}

async function showRegistrationFieldErrors(page: Page): Promise<void> {
    await page.goto(REGISTER_PATH)
    await submitIncompleteRegistration(page)
}

async function showGoogleProfileCompletion(page: Page): Promise<void> {
    await page.goto(LOGIN_PATH)
    await page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(page.getByRole('textbox', { name: 'Nickname' })).toBeVisible()
}

async function showOpenLanguageMenu(page: Page): Promise<void> {
    await page.goto(LOGIN_PATH)
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()
    await openLanguageMenu(page)
}

/**
 * The panda lies on a see-through layer over the whole page. While it is there, axe cannot tell the colours
 * under it, and checks no contrast at all without failing. It is decoration only, so it is hidden for the scan.
 */
async function hideDecorativeOverlay(page: Page): Promise<void> {
    await page.addStyleTag({ content: '[data-layer="overlay"] { display: none; }' })
}

const SCANNED_SCREENS = [
    { screenName: 'the login with its error banner', showScreen: showLoginErrorBanner },
    { screenName: 'the registration with field errors and the strength meter', showScreen: showRegistrationFieldErrors },
    { screenName: 'the code step of the password reset', showScreen: showResetCodeStep },
    { screenName: 'the password updated pop-up', showScreen: showPasswordUpdatedPopUp },
    { screenName: 'the Google profile completion', showScreen: showGoogleProfileCompletion },
    { screenName: 'the open language menu', showScreen: showOpenLanguageMenu }
]

for (const theme of THEMES) {
    test.describe(`access screens, ${theme} theme`, () => {
        test.use({ colorScheme: theme, contextOptions: { reducedMotion: 'reduce' } })

        for (const { screenName, showScreen } of SCANNED_SCREENS) {
            test(`given ${screenName} in the ${theme} theme, when axe scans it, then it finds no violations`, async ({ page }) => {
                await showScreen(page)
                await expect(page.locator('html')).toContainClass(theme)
                await hideDecorativeOverlay(page)

                const scan = await new AxeBuilder({ page }).withTags(WCAG_A_AND_AA_TAGS).analyze()
                const violations = scan.violations.map(({ id, help, nodes }) => ({
                    rule: id,
                    help,
                    elements: nodes.map(({ target, failureSummary }) => ({ selector: target.join(' '), failureSummary }))
                }))
                expect(violations).toEqual([])
                expect(scan.passes.map(({ id }) => id)).toContain('color-contrast')
            })
        }
    })
}
