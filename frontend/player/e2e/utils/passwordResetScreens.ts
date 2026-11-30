import { expect, type Page } from '@playwright/test'
import { DEMO_ACCOUNT } from '../../src/player-identity/api/demoAuthService.ts'
import { FORGOT_PASSWORD_PATH } from '../../src/player-identity/routePaths.ts'

/** The code the demo service "sends" by email. */
const DEMO_RESET_CODE = '123456'
const STRONG_NEW_PASSWORD = 'bamboo-forest-explosion-42'

export async function showResetCodeStep(page: Page): Promise<void> {
    await page.goto(FORGOT_PASSWORD_PATH)
    await page.getByRole('textbox', { name: 'Email' }).fill(DEMO_ACCOUNT.email)
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
}

export async function showPasswordUpdatedPopUp(page: Page): Promise<void> {
    await showResetCodeStep(page)
    await page.getByRole('textbox', { name: 'Code' }).fill(DEMO_RESET_CODE)
    await page.getByRole('button', { name: 'Confirm code' }).click()
    await page.getByLabel('New password', { exact: true }).fill(STRONG_NEW_PASSWORD)
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByRole('dialog', { name: 'Password updated' })).toBeVisible()
}
