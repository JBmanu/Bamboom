import { expect, test } from '@playwright/test'
import { LOGIN_PATH } from '../src/player-identity/routePaths.ts'
import { showPasswordUpdatedPopUp } from './utils/passwordResetScreens.ts'
import { tabUntilFocused } from './utils/keyboard.ts'

// With the animations on, unlike the axe scans: the pop-up closes only after its exit animation has ended.
test('given the password updated pop-up, when the player presses Escape, then the login opens', async ({ page }) => {
    await showPasswordUpdatedPopUp(page)
    await expect(page.getByRole('button', { name: 'Go to login' })).toBeFocused()

    await page.keyboard.press('Escape')

    await expect(page).toHaveURL(LOGIN_PATH)
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
})

test('given the language menu opened from the keyboard, when the player presses Escape, then it closes and the focus returns to its button', async ({
    page
}) => {
    await page.goto(LOGIN_PATH)
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()
    const languageButton = page.getByRole('button', { name: 'Language: English' })
    const italianChoice = page.getByRole('button', { name: 'Italiano' })

    await tabUntilFocused(page, languageButton)
    await page.keyboard.press('Enter')
    await expect(italianChoice).toBeVisible()
    await expect(languageButton).toHaveAttribute('aria-expanded', 'true')

    // The focus has to leave the button first, or finding it there after Escape would prove nothing.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'English', exact: true })).toBeFocused()

    await page.keyboard.press('Escape')

    await expect(italianChoice).toBeHidden()
    await expect(languageButton).toHaveAttribute('aria-expanded', 'false')
    await expect(languageButton).toBeFocused()
})
