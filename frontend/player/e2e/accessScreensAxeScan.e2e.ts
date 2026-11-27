import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { DEMO_ACCOUNT } from '../src/player-identity/api/demoAuthService.ts'
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, REGISTER_PATH } from '../src/player-identity/routePaths.ts'

const WCAG_A_AND_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const THEMES = ['light', 'dark'] as const
/** The code the demo service "sends" by email. */
const DEMO_RESET_CODE = '123456'
const STRONG_NEW_PASSWORD = 'bamboo-forest-explosion-42'

async function showLoginErrorBanner(page: Page): Promise<void> {
    await page.goto(LOGIN_PATH)
    await page.getByRole('textbox', { name: 'Email' }).fill(DEMO_ACCOUNT.email)
    await page.getByLabel('Password', { exact: true }).fill('not-the-demo-password')
    await page.getByRole('button', { name: 'Log in now' }).click()
    await expect(page.getByText('Email or password is incorrect.')).toBeVisible()
}

async function showRegistrationFieldErrors(page: Page): Promise<void> {
    await page.goto(REGISTER_PATH)
    await page.getByLabel('Password', { exact: true }).fill('panda')
    await page.getByRole('button', { name: 'Create my account' }).click()
    await expect(page.getByText('This field is required.').first()).toBeVisible()
    // The meter loads its dictionaries on demand: without this the scan could run while it is still empty.
    await expect(page.getByText(/^(Very weak|Weak|Fair|Good|Strong)$/)).toBeVisible()
}

async function showResetCodeStep(page: Page): Promise<void> {
    await page.goto(FORGOT_PASSWORD_PATH)
    await page.getByRole('textbox', { name: 'Email' }).fill(DEMO_ACCOUNT.email)
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
}

async function showPasswordUpdatedPopUp(page: Page): Promise<void> {
    await showResetCodeStep(page)
    await page.getByRole('textbox', { name: 'Code' }).fill(DEMO_RESET_CODE)
    await page.getByRole('button', { name: 'Confirm code' }).click()
    await page.getByLabel('New password', { exact: true }).fill(STRONG_NEW_PASSWORD)
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByRole('dialog', { name: 'Password updated' })).toBeVisible()
}

async function showGoogleProfileCompletion(page: Page): Promise<void> {
    await page.goto(LOGIN_PATH)
    await page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(page.getByRole('textbox', { name: 'Nickname' })).toBeVisible()
}

async function showOpenLanguageMenu(page: Page): Promise<void> {
    await page.goto(LOGIN_PATH)
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()
    await page.getByRole('button', { name: 'Language: English' }).click()
    await expect(page.getByRole('button', { name: 'Italiano' })).toBeVisible()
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
        // Without the transitions every screen is scanned in its final colours, never halfway through a fade.
        test.use({ colorScheme: theme, contextOptions: { reducedMotion: 'reduce' } })

        for (const { screenName, showScreen } of SCANNED_SCREENS) {
            test(`given ${screenName} in the ${theme} theme, when axe scans it, then it finds no violations`, async ({ page }) => {
                await showScreen(page)
                await expect(page.locator('html')).toContainClass(theme)
                await hideDecorativeOverlay(page)

                const scan = await new AxeBuilder({ page }).withTags(WCAG_A_AND_AA_TAGS).analyze()

                // Only what is needed to fix it: the full axe report is too long to read in a failure.
                const violations = scan.violations.map(({ id, help, nodes }) => ({
                    rule: id,
                    help,
                    elements: nodes.map(({ target, failureSummary }) => ({ selector: target.join(' '), failureSummary }))
                }))
                expect(violations).toEqual([])
                // What axe cannot judge does not fail: without this, a scan that checks no contrast would stay green.
                expect(scan.passes.map(({ id }) => id)).toContain('color-contrast')
            })
        }
    })
}
