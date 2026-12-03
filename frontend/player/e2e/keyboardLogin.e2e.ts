import { expect, test } from '@playwright/test'
import { DEMO_ACCOUNT } from '../src/player-identity/api/services/demoAuthService.ts'
import { LOGIN_PATH } from '../src/player-identity/routePaths.ts'
import { tabUntilFocused } from './utils/keyboard.ts'

test('given only the keyboard, when the player logs in with the demo account, then the home opens', async ({ page }) => {
    await page.goto(LOGIN_PATH)
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()

    await tabUntilFocused(page, page.getByRole('textbox', { name: 'Email' }))
    await page.keyboard.type(DEMO_ACCOUNT.email)
    // Exact: the "Show password" button has "password" in its name too.
    await tabUntilFocused(page, page.getByLabel('Password', { exact: true }))
    await page.keyboard.type(DEMO_ACCOUNT.password)
    // Enter on the button, not in the field: the button itself must be reachable.
    await tabUntilFocused(page, page.getByRole('button', { name: 'Log in now' }))
    await page.keyboard.press('Enter')

    await expect(page.getByRole('heading', { name: 'Welcome to Bamboom' })).toBeVisible()
})
