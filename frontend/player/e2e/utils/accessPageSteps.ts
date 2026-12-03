import { expect, type Page } from '@playwright/test'
import { DEMO_ACCOUNT } from '../../src/player-identity/api/services/demoAuthService.ts'

/** On the login: ends with the banner that refuses the password. */
export async function submitWrongPassword(page: Page): Promise<void> {
    await page.getByRole('textbox', { name: 'Email' }).fill(DEMO_ACCOUNT.email)
    await page.getByLabel('Password', { exact: true }).fill('not-the-demo-password')
    await page.getByRole('button', { name: 'Log in now' }).click()
    await expect(page.getByText('Email or password is incorrect.')).toBeVisible()
}

/** On the registration: ends with the field errors and the strength meter on screen. */
export async function submitIncompleteRegistration(page: Page): Promise<void> {
    await page.getByLabel('Password', { exact: true }).fill('panda')
    await page.getByRole('button', { name: 'Create my account' }).click()
    await expect(page.getByText('This field is required.').first()).toBeVisible()
    // The meter loads its dictionaries on demand: what follows must not run while it is still empty.
    await expect(page.getByText(/^(Very weak|Weak|Fair|Good|Strong)$/)).toBeVisible()
}

export async function openLanguageMenu(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Language: English' }).click()
    await expect(page.getByRole('button', { name: 'Italiano' })).toBeVisible()
}
