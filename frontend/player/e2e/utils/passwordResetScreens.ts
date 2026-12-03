import { expect, type Page } from '@playwright/test'
import { DEMO_ACCOUNT } from '../../src/player-identity/api/services/demoAuthService.ts'
import { FORGOT_PASSWORD_PATH } from '../../src/player-identity/routePaths.ts'

/** The code the demo service "sends" by email. */
const DEMO_RESET_CODE = '123456'
const STRONG_NEW_PASSWORD = 'bamboo-forest-explosion-42'

/** From the email step, as the player sees it: no page load, so it can be part of a longer journey. */
export async function requestResetCode(page: Page): Promise<void> {
    await page.getByRole('textbox', { name: 'Email' }).fill(DEMO_ACCOUNT.email)
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
}

/** From the code step to the pop-up that says the password has been updated. */
export async function saveNewPassword(page: Page): Promise<void> {
    await page.getByRole('textbox', { name: 'Code' }).fill(DEMO_RESET_CODE)
    await page.getByRole('button', { name: 'Confirm code' }).click()
    await page.getByLabel('New password', { exact: true }).fill(STRONG_NEW_PASSWORD)
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByRole('dialog', { name: 'Password updated' })).toBeVisible()
}

export async function showResetCodeStep(page: Page): Promise<void> {
    await page.goto(FORGOT_PASSWORD_PATH)
    await requestResetCode(page)
}

export async function showPasswordUpdatedPopUp(page: Page): Promise<void> {
    await showResetCodeStep(page)
    await saveNewPassword(page)
}
